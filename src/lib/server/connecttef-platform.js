import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

async function requireAdmin(service, userId) {
  const user = await service.entities.User.get(userId);
  if (!user || user.role !== "admin") throw fail("Acesso restrito ao portal central.", 403);
  return user;
}

export const saveOrganizationConnectTef = createServerFn({ method: "POST" })
  .validator(z.object({
    organizationId: z.string().min(1).max(64),
    apiKey: z.string().min(10).max(500).optional().or(z.literal("")),
    document: z.string().min(5).max(30).optional().or(z.literal("")),
    webhookToken: z.string().min(16).max(500).optional().or(z.literal("")),
  }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    await requireAdmin(service, context.user.id);
    const organization = await service.entities.Organization.get(data.organizationId);
    if (!organization) throw fail("Organização não encontrada.", 404);
    const patch = {};
    if (data.apiKey) patch.connecttef_api_key = data.apiKey;
    if (data.document) patch.connecttef_document = data.document;
    if (data.webhookToken) patch.connecttef_webhook_token = data.webhookToken;
    if (!Object.keys(patch).length) throw fail("Informe ao menos uma configuração ConnectTEF.");
    await service.entities.Organization.update(data.organizationId, patch);
    return { ok: true };
  });

export async function getOrganizationConnectTef(db, organizationId) {
  const organization = await db.entities.Organization.get(organizationId);
  return {
    apiKey: organization?.connecttef_api_key || "",
    document: organization?.connecttef_document || "",
  };
}

export const fetchOrganizationConnectTef = createServerFn({ method: "GET" })
  .validator(z.object({ organizationId: z.string().min(1).max(64) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    await requireAdmin(service, context.user.id);
    const organization = await service.entities.Organization.get(data.organizationId);
    if (!organization) throw fail("Organização não encontrada.", 404);
    return {
      apiKeyMasked: organization?.connecttef_api_key ? "••••••••••••" : "",
      document: organization?.connecttef_document || "",
      webhookTokenMasked: organization?.connecttef_webhook_token ? "••••••••••••" : "",
    };
  });
