import { createFileRoute } from "@tanstack/react-router";
import { createEntityClient, findUserFromRequest } from "@/lib/db.server";
import { DELIVERY_PROVIDERS } from "@/lib/delivery-integrations";
import { verifyIfoodSignature } from "@/lib/server/ifood-api.server";
import { getIfoodCredentials } from "@/lib/server/ifood-credentials";
import { importIfoodPlacedOrders, persistIfoodEvents } from "@/lib/server/ifood-events.server";
import { ifoodRequest } from "@/lib/server/ifood-api.server";
import { z } from "zod";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { authorize } from "@/lib/server/authorization";

const json = (body, status = 200) => Response.json(body, { status });
const providerKeys = new Set(DELIVERY_PROVIDERS.map((provider) => provider.key));
async function readLimitedBody(request, maxBytes) {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size);
  } finally {
    reader.releaseLock();
  }
}

async function handle({ request, params }) {
  const provider = params.provider;
  if (!providerKeys.has(provider)) return json({ error: "Provedor não suportado." }, 404);
  const client = createEntityClient();
  try {
    if (request.method === "POST") {
      if (provider === "ifood") {
        const contentLength = Number(request.headers.get("content-length") || 0);
        if (contentLength > 256 * 1024) return json({ error: "Evento muito grande." }, 413);
        const rawBody = await readLimitedBody(request, 256 * 1024);
        if (!rawBody) return json({ error: "Evento muito grande." }, 413);
        let event;
        try { event = JSON.parse(rawBody.toString("utf8")); } catch { return json({ error: "JSON inválido." }, 400); }
        if (!event || Array.isArray(event) || typeof event !== "object" || !event.id || !event.merchantId) return json({ error: "Evento iFood inválido." }, 400);
        const integrations = await client.entities.DeliveryIntegration.filter({ provider_key: "ifood", external_account_ref: String(event.merchantId), status: "configured" }, { limit: 1 });
        if (!integrations[0]) return json({ accepted: true, ignored: true }, 202);
        let clientSecret = getIfoodCredentials(integrations[0]).clientSecret;
        if (integrations[0].client_id_ciphertext && integrations[0].client_secret_ciphertext) {
          try { clientSecret = getIfoodCredentials(integrations[0]).clientSecret; }
          catch { return json({ error: "Credenciais iFood desta loja indisponíveis." }, 503); }
        }
        if (!verifyIfoodSignature(rawBody, request.headers.get("x-ifood-signature"), clientSecret)) return json({ error: "Assinatura iFood inválida." }, 401);
        await persistIfoodEvents([event], integrations[0], { signatureStatus: "verified" });
        const credentials = getIfoodCredentials(integrations[0]);
        const importedOrders = await importIfoodPlacedOrders([event], integrations[0], (orderId) => ifoodRequest(`/order/v1.0/orders/${encodeURIComponent(orderId)}`, {}, credentials));
        return json({ accepted: true, importedOrders }, 202);
      }
      const rawBody = await readLimitedBody(request, 64 * 1024);
      if (!rawBody) return json({ error: "Requisicao muito grande." }, 413);
      let body;
      try { body = JSON.parse(rawBody.toString("utf8")); } catch { return json({ error: "JSON invalido." }, 400); }
      const input = z.object({ operation: z.enum(["orders", "catalog", "status", "stock", "payments"]).optional(), input: z.record(z.string(), z.unknown()).optional() }).passthrough().safeParse(body);
      if (!input.success) return json({ error: "Requisicao de integracao invalida." }, 400);
      body = input.data;
      const isWebhook = request.headers.get("x-mesaos-webhook") === "true" || request.headers.get("x-webhook-event");
      if (isWebhook) {
        return json({ error: "Webhooks de provedores ainda não estão configurados. Nenhum evento foi aceito." }, 503);
      }
      const user = await findUserFromRequest(request);
      if (!user || user.role === "admin" || !user.organization_id || !user.establishment_id) return json({ error: "Acesso restrito a usuários de um estabelecimento ativo." }, 403);
      const operation = ["orders", "catalog", "status", "stock", "payments"].includes(body.operation) ? body.operation : "status";
      await authorize(client, user, operation === "status" ? "settings.view" : "settings.integrations.update");
      await requireTenantAccess(client, user, `integration:${provider}`);
      return json({ error: "Este conector ainda está em sandbox e não envia operações ao provedor.", provider, operation, sandbox: true }, 501);
    }
    return json({ provider, sandbox: true, capabilities: DELIVERY_PROVIDERS.find((item) => item.key === provider).capabilities });
  } catch (error) {
    return json({ error: error.message || "Falha na integração." }, error.status || 500);
  }
}

export const Route = createFileRoute("/api/integrations/$provider")({ server: { handlers: { GET: handle, POST: handle } } });
