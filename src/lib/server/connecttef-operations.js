import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createEntityClient } from "@/lib/db.server";
import { fail } from "@/lib/server/connecttef";
import { requireTenantAccess } from "@/lib/server/entitlements";

const DEFAULT_API_BASE = process.env.CONNECTTEF_API_BASE_URL || "https://api.connecttef.com.br";

async function context(service, userId) {
  const user = await service.entities.User.get(userId);
  await requireTenantAccess(service, user, "smartpos");
  if (!user || (user.role !== "admin" && !["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER", "CASHIER"].includes(user.staff_role))) throw fail("Sem permissão para operar o Smart POS.", 403);
  if (!user.organization_id || !user.establishment_id) throw fail("Usuário sem estabelecimento ativo.", 403);
  const establishment = await service.entities.Establishment.get(user.establishment_id);
  const organization = await service.entities.Organization.get(user.organization_id);
  if (!establishment || establishment.organization_id !== user.organization_id) throw fail("Estabelecimento inválido.", 403);
  const apiKey = process.env.CONNECTTEF_API_KEY || organization?.connecttef_api_key || "";
  const document = organization?.connecttef_document || establishment.connecttef_document || process.env.CONNECTTEF_DOCUMENT || "";
  const smartposId = establishment.connecttef_smartpos_id || process.env.CONNECTTEF_SMARTPOS_ID || "";
  if (!apiKey || !document || !smartposId) throw fail("Configure a API Key, o documento e o Smart POS ConnectTEF.", 400);
  return { user, establishment, organization, apiKey, document, smartposId, baseUrl: establishment.connecttef_api_base_url || DEFAULT_API_BASE };
}

async function call(path, payload, ctx) {
  const response = await fetch(`${ctx.baseUrl}${path}`, { method: "POST", headers: { "x-api-key": ctx.apiKey, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw fail(body?.erro?.mensagem || body.message || body.error || `ConnectTEF respondeu HTTP ${response.status}.`, response.status >= 500 ? 502 : 400);
  return body;
}

async function trackOperation(ctx, type, reference, payload) {
  return createEntityClient().entities.IntegrationEvent.create({
    provider_key: "connecttef", direction: "outbound", event_type: type, idempotency_key: reference,
    status: "received", attempts: 1, signature_status: "not_provided", payload,
    organization_id: ctx.organization.id, establishment_id: ctx.establishment.id,
  });
}

async function updateOperation(id, patch) {
  const events = createEntityClient().entities.IntegrationEvent;
  const current = await events.get(id).catch(() => null);
  if (!current || ["processed", "failed", "ignored"].includes(current.status)) return current;
  return events.update(id, patch);
}

export const createConnectTefCustomer = createServerFn({ method: "POST" })
  .validator(z.object({ razaoSocial: z.string().min(2).max(120), email: z.string().email().max(254), whatsapp: z.string().max(30).optional() }))
  .middleware([requireUser])
  .handler(async ({ data, context: requestContext }) => {
    const ctx = await context(requestContext.getDatabase(), requestContext.user.id);
    return { ok: true, ...await call("/v1/customers", { identificadorRequisicao: `mesaos-${ctx.organization.id}`, documentoCliente: ctx.document, razaoSocial: data.razaoSocial, email: data.email, whatsapp: data.whatsapp || "" }, ctx) };
  });

export const removeConnectTefQueue = createServerFn({ method: "POST" })
  .validator(z.object({ referenciaOperacao: z.string().uuid() }))
  .middleware([requireUser])
  .handler(async ({ data, context: requestContext }) => {
    const ctx = await context(requestContext.getDatabase(), requestContext.user.id);
    const reference = crypto.randomUUID();
    const operation = await trackOperation(ctx, "fila.remocao", reference, { referenciaOperacao: data.referenciaOperacao });
    try {
      const result = await call("/v1/queue-removals", { referencia: reference, documentoCliente: ctx.document, referenciaOperacao: data.referenciaOperacao }, ctx);
      await updateOperation(operation.id, { status: "processing", payload: { ...operation.payload, response: result } });
      return { ok: true, referencia: reference, status: result.status || "processando" };
    } catch (error) {
      await updateOperation(operation.id, { status: "failed", last_error: error.message });
      throw error;
    }
  });

export const requestConnectTefRefund = createServerFn({ method: "POST" })
  .validator(z.object({ paymentId: z.string().max(64), amountCents: z.number().int().min(1).max(100000000) }))
  .middleware([requireUser])
  .handler(async ({ data, context: requestContext }) => {
    const service = requestContext.getDatabase();
    const ctx = await context(service, requestContext.user.id);
    const payment = await service.entities.Payment.get(data.paymentId).catch(() => null);
    if (!payment || payment.organization_id !== ctx.organization.id || payment.establishment_id !== ctx.establishment.id) throw fail("Pagamento fora do estabelecimento.", 403);
    if (payment.provider !== "connecttef" || payment.status !== "PAID") throw fail("Somente pagamentos ConnectTEF aprovados podem ser estornados.", 409);
    const refunded = Number(payment.refunded_cents || 0);
    const pendingRefunds = await service.entities.IntegrationEvent.filter({ provider_key: "connecttef", direction: "outbound", event_type: "estorno.solicitado", status: { $in: ["received", "processing"] } });
    const reserved = pendingRefunds.filter((event) => event.payload?.paymentId === payment.id).reduce((sum, event) => sum + Number(event.payload?.amountCents || 0), 0);
    if (data.amountCents > Number(payment.amount_cents) - refunded - reserved) throw fail("O valor excede o saldo ainda não estornado.");
    let saved = {};
    try { saved = typeof payment.notes === "string" ? JSON.parse(payment.notes) : (payment.notes || {}); } catch { saved = {}; }
    const authorization = saved.connecttef?.autorizacao || saved.autorizacao || {};
    const required = ["codigo", "numeroTransacao", "dadosFinalizacao", "tipoPagamento"];
    if (required.some((key) => !authorization[key])) throw fail("O pagamento não possui os dados de autorização exigidos para estorno.", 409);
    const reference = crypto.randomUUID();
    const operation = await trackOperation(ctx, "estorno.solicitado", reference, { paymentId: payment.id, amountCents: data.amountCents });
    try {
      const result = await call("/v1/refunds", { referencia: reference, documentoCliente: ctx.document, smartposId: ctx.smartposId, valorCentavos: data.amountCents, pagamentoOriginal: { codigoAutorizacao: authorization.codigo, numeroTransacao: authorization.numeroTransacao, dadosFinalizacao: authorization.dadosFinalizacao, tipoPagamento: authorization.tipoPagamento } }, ctx);
      await updateOperation(operation.id, { status: "processing", payload: { ...operation.payload, response: result } });
      return { ok: true, referencia: reference, status: result.status || "processando" };
    } catch (error) {
      await updateOperation(operation.id, { status: "failed", last_error: error.message });
      throw error;
    }
  });

export const requestConnectTefPrint = createServerFn({ method: "POST" })
  .validator(z.object({ contentBase64: z.string().min(1).max(1000000) }))
  .middleware([requireUser])
  .handler(async ({ data, context: requestContext }) => {
    const ctx = await context(requestContext.getDatabase(), requestContext.user.id);
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data.contentBase64)) throw fail("O conteúdo de impressão não está em Base64 válido.");
    const reference = crypto.randomUUID();
    const operation = await trackOperation(ctx, "impressao.solicitada", reference, {});
    try {
      const result = await call("/v1/print-jobs", { referencia: reference, documentoCliente: ctx.document, smartposId: ctx.smartposId, conteudo: { tipo: "base64", base64: data.contentBase64 } }, ctx);
      await updateOperation(operation.id, { status: "processing", payload: { ...operation.payload, response: result } });
      return { ok: true, referencia: reference, status: result.status || "processando" };
    } catch (error) {
      await updateOperation(operation.id, { status: "failed", last_error: error.message });
      throw error;
    }
  });
