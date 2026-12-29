import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ifoodIsConfigured, ifoodRequest, listIfoodMerchants } from "@/lib/server/ifood-api.server";
import { decryptIfoodCredential, encryptIfoodCredential, getIfoodCredentials, ifoodCredentialStorageReady } from "@/lib/server/ifood-credentials";
import { importIfoodPlacedOrders, persistIfoodEvents } from "@/lib/server/ifood-events.server";
import { requireOrganizationModule } from "@/lib/server/modules";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const canManage = (ctx) => ctx.isPlatformAdmin || ["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER"].includes(ctx.staffRole);

async function contextFor(context) {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user) throw fail("Usuário não encontrado.", 403);
  const ctx = {
    user,
    isPlatformAdmin: user.role === "admin",
    organizationId: user.organization_id || "",
    establishmentId: user.establishment_id || "",
    staffRole: user.staff_role || "",
  };
  if (!ctx.organizationId || !ctx.establishmentId) throw fail("Sua conta não está vinculada a um estabelecimento.", 403);
  if (!canManage(ctx)) throw fail("Somente gerentes podem configurar a integração iFood.", 403);
  return { db, ctx };
}

async function findIntegration(db, ctx) {
  const found = await db.entities.DeliveryIntegration.filter({
    organization_id: ctx.organizationId,
    establishment_id: ctx.establishmentId,
    provider_key: "ifood",
  });
  return found[0] || null;
}

const safeIntegration = (integration) => integration ? ({
  id: integration.id,
  status: integration.status,
  merchantId: integration.external_account_ref || "",
  storeName: integration.display_name || "",
  lastSyncAt: integration.last_sync_at || "",
  lastError: integration.last_error || "",
}) : null;

const credentialsFromInput = (data) => {
  const clientId = String(data.clientId || "").trim();
  const clientSecret = String(data.clientSecret || "").trim();
  if (!clientId || !clientSecret) throw fail("Informe o Client ID e o Client Secret do aplicativo iFood desta loja.", 400);
  if (!ifoodCredentialStorageReady()) throw fail("O servidor precisa configurar IFOOD_CREDENTIALS_ENCRYPTION_KEY antes de salvar credenciais por estabelecimento.", 503);
  return { clientId, clientSecret };
};

const requestFor = (integration, path, options) => ifoodRequest(path, options,
  integration?.client_id_ciphertext && integration?.client_secret_ciphertext ? getIfoodCredentials(integration) : undefined);

export const getIfoodIntegration = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const [integration, events] = await Promise.all([
      findIntegration(db, ctx),
      db.entities.IntegrationEvent.filter({ organization_id: ctx.organizationId, establishment_id: ctx.establishmentId, provider_key: "ifood" }, { sort: "-created_date", limit: 12 }),
    ]);
    return {
      credentialsConfigured: Boolean(integration?.client_id_ciphertext && integration?.client_secret_ciphertext) || ifoodIsConfigured(),
      credentialStorageReady: ifoodCredentialStorageReady(),
      webhookPath: "/api/integrations/ifood",
      integration: safeIntegration(integration),
      events: events.map((event) => ({ id: event.id, type: event.event_type, status: event.status, createdAt: event.created_date, orderId: event.payload?.order_id || "" })),
    };
  });

export const listIfoodStores = createServerFn({ method: "POST" })
  .validator(z.object({ clientId: z.string().trim().min(1).max(240), clientSecret: z.string().trim().min(1).max(240) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const [stores, configuredIntegrations] = await Promise.all([
      listIfoodMerchants(credentialsFromInput(data)),
      db.entities.DeliveryIntegration.filter({ provider_key: "ifood", status: "configured" }),
    ]);
    const claimedByOthers = new Set(configuredIntegrations
      .filter((integration) => integration.organization_id !== ctx.organizationId || integration.establishment_id !== ctx.establishmentId)
      .map((integration) => integration.external_account_ref)
      .filter(Boolean));
    return stores.filter((store) => !claimedByOthers.has(store.id));
  });

export const connectIfoodStore = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ merchantId: z.string().trim().min(1).max(100), clientId: z.string().trim().min(1).max(240), clientSecret: z.string().trim().min(1).max(240) }))
  .handler(async ({ data, context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const credentials = credentialsFromInput(data);
    const stores = await listIfoodMerchants(credentials);
    const store = stores.find((item) => item.id === data.merchantId);
    if (!store) throw fail("Essa loja não está autorizada para o aplicativo iFood do MesaOS.", 403);

    const claimed = await db.entities.DeliveryIntegration.filter({ provider_key: "ifood", external_account_ref: store.id, status: "configured" });
    if (claimed.some((item) => item.establishment_id !== ctx.establishmentId || item.organization_id !== ctx.organizationId))
      throw fail("Essa loja iFood já está vinculada a outro estabelecimento MesaOS.", 409);

    const existing = await findIntegration(db, ctx);
    const fields = {
      organization_id: ctx.organizationId,
      establishment_id: ctx.establishmentId,
      provider_key: "ifood",
      display_name: store.name,
      external_account_ref: store.id,
      status: "configured",
      capabilities: ["orders", "events", "merchant"],
      last_error: "",
      client_id_ciphertext: encryptIfoodCredential(credentials.clientId),
      client_secret_ciphertext: encryptIfoodCredential(credentials.clientSecret),
    };
    const integration = existing
      ? await db.entities.DeliveryIntegration.update(existing.id, fields)
      : await db.entities.DeliveryIntegration.create(fields);
    return safeIntegration(integration);
  });

export const disconnectIfoodStore = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const integration = await findIntegration(db, ctx);
    if (integration) await db.entities.DeliveryIntegration.update(integration.id, { status: "paused" });
    return { ok: true };
  });

export const checkIfoodStore = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const integration = await findIntegration(db, ctx);
    if (!integration?.external_account_ref || integration.status !== "configured") throw fail("Vincule uma loja iFood antes de testar.", 409);
    const status = await requestFor(integration, `/merchant/v1.0/merchants/${encodeURIComponent(integration.external_account_ref)}/status`);
    await db.entities.DeliveryIntegration.update(integration.id, { last_sync_at: new Date().toISOString(), last_error: "" });
    const entries = Array.isArray(status) ? status : status?.operations || [];
    return entries.slice(0, 20).map((entry) => ({
      operation: String(entry.operation || "LOJA"),
      salesChannel: String(entry.salesChannel || ""),
      available: entry.available === true,
      state: String(entry.state || "UNKNOWN"),
      message: String(entry.message?.title || ""),
    }));
  });

export const syncIfoodEvents = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const integration = await findIntegration(db, ctx);
    if (!integration?.external_account_ref || integration.status !== "configured") throw fail("Vincule uma loja iFood antes de sincronizar.", 409);
    const result = await requestFor(integration, "/order/v1.0/orders:polling", {
      headers: { "x-polling-merchants": integration.external_account_ref },
    });
    const events = Array.isArray(result?.events) ? result.events.slice(0, 100) : [];
    const persisted = await persistIfoodEvents(events, integration);
    const importedOrders = await importIfoodPlacedOrders(events, integration, (orderId) => requestFor(integration, `/order/v1.0/orders/${encodeURIComponent(orderId)}`));
    if (persisted.length) {
      await requestFor(integration, "/order/v1.0/orders:acknowledgment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ acknowledgedEventIds: persisted.map((event) => event.id) }),
      });
    }
    await db.entities.DeliveryIntegration.update(integration.id, { last_sync_at: new Date().toISOString(), last_error: "" });
    return { received: persisted.length, importedOrders, events: persisted };
  });

async function ifoodContext(context) {
  await requireOrganizationModule(context, "integration:ifood");
  const { db, ctx } = await contextFor(context);
  const integration = await findIntegration(db, ctx);
  if (!integration?.external_account_ref || integration.status !== "configured") throw fail("Vincule uma loja iFood antes de usar este recurso.", 409);
  return { db, ctx, integration };
}

export const getIfoodReviewSummary = createServerFn({ method: "POST" }).middleware([requireUser]).handler(async ({ context }) => {
  const { integration } = await ifoodContext(context);
  return requestFor(integration, `/review/v2.0/merchants/${encodeURIComponent(integration.external_account_ref)}/summary`);
});

export const getIfoodReviews = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ page: z.number().int().min(1).max(10000).default(1), pageSize: z.number().int().min(1).max(50).default(10), status: z.enum(["CREATED", "NOT_REPLIED", "REPLIED", "PUBLISHED"]).optional() }))
  .handler(async ({ data, context }) => {
    const { integration } = await ifoodContext(context);
    const query = new URLSearchParams({ page: String(data.page), pageSize: String(data.pageSize), addCount: "true" });
    if (data.status) query.set("status", data.status);
    return requestFor(integration, `/review/v2.0/merchants/${encodeURIComponent(integration.external_account_ref)}/reviews?${query}`);
  });

export const getIfoodReview = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ reviewId: z.string().trim().min(1).max(160) }))
  .handler(async ({ data, context }) => {
    const { integration } = await ifoodContext(context);
    return requestFor(integration, `/review/v2.0/merchants/${encodeURIComponent(integration.external_account_ref)}/reviews/${encodeURIComponent(data.reviewId)}`);
  });

export const replyToIfoodReview = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ reviewId: z.string().trim().min(1).max(160), text: z.string().trim().min(10).max(300) }))
  .handler(async ({ data, context }) => {
    const { integration } = await ifoodContext(context);
    const path = `/review/v2.0/merchants/${encodeURIComponent(integration.external_account_ref)}/reviews/${encodeURIComponent(data.reviewId)}`;
    const review = await requestFor(integration, path);
    if (String(review?.status || review?.review?.status || review?.data?.status || "").toUpperCase() !== "NOT_REPLIED") throw fail("Só é possível responder avaliações pendentes.", 409);
    return requestFor(integration, `${path}/answers`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: data.text }) });
  });

async function findIfoodShippingOrder(db, ctx, id) {
  const order = await db.entities.Order.get(id);
  if (!order || order.organization_id !== ctx.organizationId || order.establishment_id !== ctx.establishmentId) throw fail("Pedido não encontrado neste estabelecimento.", 404);
  if (order.external_provider !== "ifood" || !order.external_order_id) throw fail("Este pedido não está vinculado a um pedido iFood.", 409);
  if (order.delivery_type !== "delivery" || !/MERCHANT|STORE|RESTAURANT|OWN/i.test(order.external_delivery_by || "")) throw fail("Este pedido não permite contratar entregador pelo iFood.", 409);
  return order;
}

export const getIfoodShippingAvailability = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ orderId: z.string().trim().min(1).max(160) }))
  .handler(async ({ data, context }) => {
    const { db, ctx, integration } = await ifoodContext(context);
    const order = await findIfoodShippingOrder(db, ctx, data.orderId);
    if (order.status !== "READY") throw fail("Marque o pedido como pronto antes de cotar o entregador.", 409);
    const quote = await requestFor(integration, `/shipping/v1.0/orders/${encodeURIComponent(order.external_order_id)}/deliveryAvailabilities`);
    if (!quote?.id) throw fail("O iFood não retornou uma cotação válida.", 502);
    await db.entities.Order.update(order.id, { ifood_shipping_quote_id: String(quote.id), ifood_shipping_quote_expires_at: String(quote.expirationAt || ""), ifood_shipping_quote: quote, ifood_shipping_status: "QUOTED" });
    return quote;
  });

export const requestIfoodDriver = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ orderId: z.string().trim().min(1).max(160), quoteId: z.string().trim().min(1).max(160) }))
  .handler(async ({ data, context }) => {
    const { db, ctx, integration } = await ifoodContext(context);
    const order = await findIfoodShippingOrder(db, ctx, data.orderId);
    if (order.status !== "READY") throw fail("O pedido precisa estar pronto para solicitar o entregador.", 409);
    if (["REQUESTED", "ASSIGNED", "CANCELLATION_REQUESTED"].includes(order.ifood_shipping_status)) throw fail("Este pedido já tem uma solicitação ativa.", 409);
    if (String(order.ifood_shipping_quote_id || "") !== data.quoteId) throw fail("Cotação inválida para este pedido; consulte novamente.", 409);
    if (order.ifood_shipping_quote_expires_at && Date.parse(order.ifood_shipping_quote_expires_at) <= Date.now()) throw fail("Cotação expirada; consulte novamente.", 409);
    const result = await requestFor(integration, `/shipping/v1.0/orders/${encodeURIComponent(order.external_order_id)}/requestDriver`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quoteId: data.quoteId }) });
    await db.entities.Order.update(order.id, { ifood_shipping_status: "REQUESTED", ifood_shipping_requested_at: new Date().toISOString() });
    return { ...result, status: "REQUESTED" };
  });

export const cancelIfoodDriverRequest = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ orderId: z.string().trim().min(1).max(160) }))
  .handler(async ({ data, context }) => {
    const { db, ctx, integration } = await ifoodContext(context);
    const order = await findIfoodShippingOrder(db, ctx, data.orderId);
    if (order.ifood_shipping_status !== "REQUESTED") throw fail("Só é possível cancelar antes da confirmação do entregador.", 409);
    const result = await requestFor(integration, `/shipping/v1.0/orders/${encodeURIComponent(order.external_order_id)}/cancelRequestDriver`, { method: "POST", headers: { "content-type": "application/json" } });
    await db.entities.Order.update(order.id, { ifood_shipping_status: "CANCELLATION_REQUESTED" });
    return result;
  });

export const getIfoodShippingTracking = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ orderId: z.string().trim().min(1).max(160) }))
  .handler(async ({ data, context }) => {
    const { db, ctx, integration } = await ifoodContext(context);
    const order = await findIfoodShippingOrder(db, ctx, data.orderId);
    if (order.ifood_shipping_status !== "ASSIGNED") throw fail("O rastreamento fica disponível após a confirmação do entregador.", 409);
    const lastRead = Date.parse(order.ifood_shipping_tracking_read_at || "");
    if (Number.isFinite(lastRead) && Date.now() - lastRead < 30000) throw fail("Aguarde 30 segundos entre consultas de rastreamento.", 429);
    const result = await requestFor(integration, `/shipping/v1.0/orders/${encodeURIComponent(order.external_order_id)}/tracking`);
    await db.entities.Order.update(order.id, { ifood_shipping_tracking_read_at: new Date().toISOString() });
    return result;
  });

export const getIfoodCancellationReasons = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ orderId: z.string().trim().min(1).max(160) }))
  .handler(async ({ data, context }) => {
    const { db, ctx, integration } = await ifoodContext(context);
    const order = await db.entities.Order.get(data.orderId).catch(() => null);
    if (!order || order.organization_id !== ctx.organizationId || order.establishment_id !== ctx.establishmentId || order.external_provider !== "ifood") throw fail("Pedido iFood não encontrado neste estabelecimento.", 404);
    const result = await requestFor(integration, `/order/v1.0/orders/${encodeURIComponent(order.external_order_id)}/cancellationReasons`);
    return (Array.isArray(result) ? result : result?.reasons || []).map((reason) => ({ code: String(reason.code || ""), description: String(reason.description || "") })).filter((reason) => reason.code && reason.description);
  });

export const requestIfoodOrderCancellation = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ orderId: z.string().trim().min(1).max(160), reason: z.string().trim().min(1).max(40) }))
  .handler(async ({ data, context }) => {
    const { db, ctx, integration } = await ifoodContext(context);
    const order = await db.entities.Order.get(data.orderId).catch(() => null);
    if (!order || order.organization_id !== ctx.organizationId || order.establishment_id !== ctx.establishmentId || order.external_provider !== "ifood") throw fail("Pedido iFood não encontrado neste estabelecimento.", 404);
    if (["CANCELLED", "COMPLETED", "DELIVERED"].includes(order.status) || order.ifood_pending_action === "CANCEL_REQUESTED") throw fail("Este pedido não aceita outra solicitação de cancelamento.", 409);
    const reasonsResult = await requestFor(integration, `/order/v1.0/orders/${encodeURIComponent(order.external_order_id)}/cancellationReasons`);
    const reasons = Array.isArray(reasonsResult) ? reasonsResult : reasonsResult?.reasons || [];
    if (!reasons.some((item) => String(item.code) === data.reason)) throw fail("Motivo de cancelamento inválido para este pedido.", 400);
    const result = await requestFor(integration, `/order/v1.0/orders/${encodeURIComponent(order.external_order_id)}/requestCancellation`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: data.reason }) });
    await db.entities.Order.update(order.id, { ifood_pending_action: "CANCEL_REQUESTED", ifood_cancel_reason: data.reason, external_order_status: "CANCELLATION_REQUESTED" });
    return { ...result, status: "CANCELLATION_REQUESTED" };
  });
