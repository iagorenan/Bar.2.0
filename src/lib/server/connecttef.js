import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { withTransaction } from "@/lib/db.server";
import { registerSmartPosTerminal } from "@/lib/server/terminals";

const API_BASE = process.env.CONNECTTEF_API_BASE_URL || "https://api.connecttef.com.br";
const envApiKey = () => process.env.CONNECTTEF_API_KEY || "";
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

function assertConfigured(apiKey) {
  if (!apiKey) throw fail("A integração ConnectTEF ainda não foi configurada para este estabelecimento.", 503);
}

async function connecttef(path, options = {}, config = {}) {
  const apiKey = config.apiKey || envApiKey();
  assertConfigured(apiKey);
  const response = await fetch(`${config.baseUrl || API_BASE}${path}`, {
    ...options,
    headers: { "x-api-key": apiKey, "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!response.ok) {
    const message = body?.erro?.mensagem || body?.message || body?.error || `ConnectTEF respondeu HTTP ${response.status}.`;
    const error = fail(message, response.status >= 500 ? 502 : 400);
    // Preserva metadados da ConnectTEF para decisoes de fluxo (ex.: key de teste).
    error.connecttefCode = body?.erro?.codigo || "";
    error.connecttefStatus = response.status;
    throw error;
  }
  return body;
}

async function workspaceContext(service, userId) {
  if (!userId) throw fail("Sessao sem usuario identificado. Entre novamente.", 401);
  const user = await service.entities.User.get(userId);
  if (!user) throw fail("Usuario nao encontrado. Entre novamente.", 401);
  await requireTenantAccess(service, user, "smartpos");
  if (!user || (user.role !== "admin" && !["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER", "CASHIER"].includes(user.staff_role))) throw fail("Sem permissão para operar o Smart POS.", 403);
  if (!user.organization_id || !user.establishment_id) throw fail("Usuário sem estabelecimento vinculado.", 400);
  const establishment = await service.entities.Establishment.get(user.establishment_id);
  const organization = await service.entities.Organization.get(user.organization_id);
  if (!organization?.id) throw fail("Organizacao desta conta nao encontrada. Confira o vinculo do usuario.", 404);
  if (!establishment?.id || establishment.organization_id !== organization.id) throw fail("Estabelecimento ativo nao pertence a esta organizacao.", 403);
  const config = {
    baseUrl: establishment?.connecttef_api_base_url || API_BASE,
    apiKey: envApiKey() || organization?.connecttef_api_key || "",
    document: organization?.connecttef_document || establishment?.connecttef_document || process.env.CONNECTTEF_DOCUMENT || "",
    smartposId: establishment?.connecttef_smartpos_id || process.env.CONNECTTEF_SMARTPOS_ID || "",
  };
  return { user, organization, organizationId: user.organization_id, establishmentId: user.establishment_id, establishment, config };
}

export const generateSmartPosQrCode = createServerFn({ method: "POST" })
  .validator(z.object({ documentoCliente: z.string().min(5).max(30), referencia: z.string().min(1).max(120) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await workspaceContext(service, context.user.id);
    const organization = ctx.organization;
    if (!organization?.id || !ctx.establishment?.id) throw fail("Nao foi possivel identificar a organizacao e o estabelecimento para gerar o QR Code.", 400);
    const enteredDocument = String(data.documentoCliente || "").replace(/\D/g, "");
    const configuredDocument = String(ctx.config.document || "").replace(/\D/g, "");
    const customerDocument = configuredDocument || enteredDocument;
    if (!customerDocument) throw fail("Cadastre o CPF/CNPJ ConnectTEF da organização no Portal Central.", 400);
    if (![11, 14].includes(customerDocument.length)) throw fail("Informe um CPF ou CNPJ válido para a conta ConnectTEF.", 400);
    if (configuredDocument && enteredDocument && configuredDocument !== enteredDocument) throw fail("O CPF/CNPJ informado é diferente do documento ConnectTEF configurado para esta organização.", 400);

    // A ConnectTEF exige que o cliente seja cadastrado antes da identificação do Smart POS.
    // Apenas API keys de producao podem gerenciar clientes; com key de teste a rota responde
    // AMBIENTE_NAO_PERMITIDO e o fluxo de /qrcode continua funcionando normalmente.
    let customerWarning = "";
    try {
      await connecttef("/v1/customers", {
        method: "POST",
        body: JSON.stringify({
          identificadorRequisicao: `mesaos-${organization.id}`,
          documentoCliente: customerDocument,
          razaoSocial: organization.legal_name || organization.trade_name || ctx.establishment.name,
          email: organization.email || ctx.user.email,
          whatsapp: organization.phone || ctx.establishment.phone || "",
        }),
      }, ctx.config);
    } catch (error) {
      if (error.connecttefCode === "AMBIENTE_NAO_PERMITIDO") {
        customerWarning = "Cadastro de cliente ignorado: a API key atual e de teste (a ConnectTEF exige key de producao para /v1/customers). O QR Code segue habilitado em modo de teste.";
      } else {
        throw error;
      }
    }

    const operation = await service.entities.IntegrationEvent.create({
      provider_key: "connecttef", direction: "outbound", event_type: "smartpos.qrcode",
      idempotency_key: data.referencia, status: "received", attempts: 1, signature_status: "not_provided",
      organization_id: ctx.organizationId, establishment_id: ctx.establishmentId,
      payload: { documentoCliente: customerDocument, referencia: data.referencia },
    });
    if (!operation?.id) throw fail("Nao foi possivel registrar a solicitacao do QR Code. Tente novamente.", 500);
    try {
      const result = await connecttef("/qrcode", {
        method: "POST",
        body: JSON.stringify({ ...data, documentoCliente: customerDocument }),
      }, ctx.config);
      if (!result?.qrCode) throw fail("A ConnectTEF não retornou o campo qrCode.", 502);
      const current = await service.entities.IntegrationEvent.get(operation.id);
      if (current.status === "received") await service.entities.IntegrationEvent.update(operation.id, { status: "processing", payload: { ...operation.payload, response: result } });
      return { ...result, organizationId: ctx.organizationId, establishmentId: ctx.establishmentId, warning: customerWarning || undefined };
    } catch (error) {
      const current = await service.entities.IntegrationEvent.get(operation.id).catch(() => null);
      if (current && !["processed", "ignored"].includes(current.status)) await service.entities.IntegrationEvent.update(operation.id, { status: "failed", last_error: error.message });
      throw error;
    }
  });

export const saveSmartPosConfig = createServerFn({ method: "POST" })
  .validator(z.object({ documentoCliente: z.string().min(5).max(30), smartposId: z.string().max(120).optional() }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await workspaceContext(service, context.user.id);
    const documentoCliente = String(data.documentoCliente || "").replace(/\D/g, "");
    const configuredDocument = String(ctx.organization?.connecttef_document || "").replace(/\D/g, "");
    if (![11, 14].includes(documentoCliente.length)) throw fail("Informe um CPF ou CNPJ válido para a conta ConnectTEF.", 400);
    if (configuredDocument && configuredDocument !== documentoCliente) throw fail("O documento informado difere do CPF/CNPJ ConnectTEF configurado para esta organização.", 400);
    const patch = { connecttef_document: documentoCliente };
    if (data.smartposId?.trim()) patch.connecttef_smartpos_id = data.smartposId.trim();
    await withTransaction(async (tx) => {
      if (patch.connecttef_smartpos_id) await registerSmartPosTerminal(tx, ctx.organizationId, ctx.establishmentId, patch.connecttef_smartpos_id);
      await tx.entities.Establishment.update(ctx.establishmentId, patch);
    });
    return { ok: true };
  });

export { connecttef, fail };
