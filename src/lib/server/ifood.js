import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ifoodIsConfigured, ifoodRequest, listIfoodMerchants } from "@/lib/server/ifood-api.server";
import { persistIfoodEvents } from "@/lib/server/ifood-events.server";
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
      credentialsConfigured: ifoodIsConfigured(),
      webhookPath: "/api/integrations/ifood",
      integration: safeIntegration(integration),
      events: events.map((event) => ({ id: event.id, type: event.event_type, status: event.status, createdAt: event.created_date, orderId: event.payload?.order_id || "" })),
    };
  });

export const listIfoodStores = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    await contextFor(context);
    return listIfoodMerchants();
  });

export const connectIfoodStore = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ merchantId: z.string().trim().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    await requireOrganizationModule(context, "integration:ifood");
    const { db, ctx } = await contextFor(context);
    const stores = await listIfoodMerchants();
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
    const status = await ifoodRequest(`/merchant/v1.0/merchants/${encodeURIComponent(integration.external_account_ref)}/status`);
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
    const result = await ifoodRequest("/order/v1.0/orders:polling", {
      headers: { "x-polling-merchants": integration.external_account_ref },
    });
    const events = Array.isArray(result?.events) ? result.events.slice(0, 100) : [];
    const persisted = await persistIfoodEvents(events, integration);
    if (persisted.length) {
      await ifoodRequest("/order/v1.0/orders:acknowledgment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ acknowledgedEventIds: persisted.map((event) => event.id) }),
      });
    }
    await db.entities.DeliveryIntegration.update(integration.id, { last_sync_at: new Date().toISOString(), last_error: "" });
    return { received: persisted.length, events: persisted };
  });
