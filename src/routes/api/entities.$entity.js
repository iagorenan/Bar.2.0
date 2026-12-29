import { createFileRoute } from "@tanstack/react-router";
import { createEntityClient, findUserFromRequest, knownEntities } from "@/lib/db.server";
import { z } from "zod";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { authorize, hasPermission } from "@/lib/server/authorization";

const json = (body, status = 200) => Response.json(body, { status });
const publicEntities = new Set(["Establishment", "Category", "Product", "AddonGroup", "Plan"]);
const canManage = (user) => user?.role === "admin" || ["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER"].includes(user?.staff_role);
const permissionByEntity = {
  Category: "categories.manage", Product: "products.update", AddonGroup: "modifiers.manage",
  Establishment: "settings.store.update", DeliveryIntegration: "settings.integrations.update",
};
const permissionFor = (entity, action, data = {}) => {
  if (entity === "Category") return "categories.manage";
  if (entity === "AddonGroup") return "modifiers.manage";
  if (entity === "Product") return action === "create" ? "products.create" : action === "delete" ? "products.delete" : Object.prototype.hasOwnProperty.call(data, "price_cents") ? "products.price.update" : "products.update";
  if (entity === "Establishment") return "settings.store.update";
  if (entity === "User") return action === "create" ? "employees.create" : "employees.update";
  return permissionByEntity[entity] || "";
};
const adminOnlyEntities = new Set(["User", "Organization", "Plan", "Subscription", "SubscriptionInvoice", "PlatformAuditLog", "OrganizationModule"]);
const serverManagedEntities = new Set(["User", "Organization", "Subscription", "SubscriptionInvoice", "PlatformAuditLog", "Payment", "CashSession", "Tab", "Order", "DiningTable", "DeliveryIntegration", "IntegrationProductMapping", "IntegrationEvent", "SmartPosTerminal", "Printer", "OrganizationModule"]);
const writableFields = {
  Category: new Set(["name", "sort_order", "active"]),
  Product: new Set(["name", "category_id", "description", "price_cents", "cost_cents", "image_url", "production_sector", "prep_minutes", "track_stock", "available", "delivery_enabled", "qr_menu_enabled", "addon_group_ids"]),
  AddonGroup: new Set(["name", "min_select", "max_select", "active", "items"]),
  Plan: new Set(["name", "description", "monthly_price_cents", "annual_price_cents", "trial_days", "establishment_limit", "user_limit", "device_limit", "features", "status", "sort_order"]),
};
const establishmentSchema = z.object({
  name: z.string().trim().min(2).max(120), slug: z.string().regex(/^[a-z0-9-]{1,80}$/), description: z.string().max(2000),
  logo_url: z.string().max(10000), banner_url: z.string().max(10000), primary_color: z.string().regex(/^#[0-9a-f]{6}$/i),
  phone: z.string().max(30), whatsapp: z.string().max(30), address_line: z.string().max(240), city: z.string().max(80), state: z.string().max(40), opening_hours: z.string().max(1000),
  is_open: z.boolean(), storefront_enabled: z.boolean(), delivery_enabled: z.boolean(), pickup_enabled: z.boolean(), qr_menu_enabled: z.boolean(),
  delivery_fee_cents: z.number().int().min(0).max(100000000), minimum_order_cents: z.number().int().min(0).max(100000000), estimated_delivery_minutes: z.number().int().min(0).max(1440),
  delivery_zones: z.array(z.object({ name: z.string().max(80).optional(), fee_cents: z.number().int().min(0).optional(), minimum_order_cents: z.number().int().min(0).optional(), eta_minutes: z.number().int().min(0).optional() }).passthrough()).max(100),
  payment_cash_enabled: z.boolean(), payment_card_enabled: z.boolean(), payment_pix_enabled: z.boolean(), pix_key: z.string().max(200), pix_key_type: z.string().max(40), pix_receiver_name: z.string().max(120), pix_receiver_city: z.string().max(80),
}).partial().strict();
const entitySchemas = {
  Category: z.object({ name: z.string().trim().min(1).max(80), sort_order: z.number().int().min(0).max(100000).optional(), active: z.boolean().optional(), organization_id: z.string().max(64).optional(), establishment_id: z.string().max(64).optional() }).strict(),
  Product: z.object({ name: z.string().trim().min(1).max(120), category_id: z.string().max(64).optional(), description: z.string().max(2000).optional(), price_cents: z.number().int().min(0).max(100000000).optional(), cost_cents: z.number().int().min(0).max(100000000).optional(), image_url: z.string().max(2000).optional(), production_sector: z.string().max(80).optional(), prep_minutes: z.number().int().min(0).max(1440).optional(), track_stock: z.boolean().optional(), available: z.boolean().optional(), delivery_enabled: z.boolean().optional(), qr_menu_enabled: z.boolean().optional(), addon_group_ids: z.array(z.string().max(64)).max(100).optional(), organization_id: z.string().max(64).optional(), establishment_id: z.string().max(64).optional() }).strict(),
  AddonGroup: z.object({ name: z.string().trim().min(1).max(120), min_select: z.number().int().min(0).max(100).optional(), max_select: z.number().int().min(1).max(100).optional(), active: z.boolean().optional(), items: z.array(z.object({ name: z.string().trim().min(1).max(120), price_cents: z.number().int().min(0).max(100000000) }).strict()).max(100).optional(), organization_id: z.string().max(64).optional(), establishment_id: z.string().max(64).optional() }).strict(),
  Plan: z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(500).optional(), monthly_price_cents: z.number().int().nonnegative(), annual_price_cents: z.number().int().nonnegative(), trial_days: z.number().int().min(0).max(365), establishment_limit: z.number().int().min(1).max(10000), user_limit: z.number().int().min(1).max(100000), device_limit: z.number().int().min(1).max(100000).optional(), features: z.array(z.string().min(1).max(80)).max(100), status: z.enum(["active", "archived"]), sort_order: z.number().int().min(0).optional() }).strict(),
};
const createEntities = new Set(Object.keys(writableFields));
const deleteEntities = new Set(["Category", "Product", "AddonGroup"]);
const selfServiceReadEntities = new Set(["Organization", "Establishment", "Plan", "Subscription", "SubscriptionInvoice", "DeliveryIntegration"]);
const ownerReadEntities = new Set(["SubscriptionInvoice", "PlatformAuditLog", "OrganizationModule"]);
const secureIntegrationFields = new Set(["secret", "access_token", "refresh_token", "client_secret", "api_key", "webhook_secret", "connecttef_api_key", "connecttef_webhook_token", "session_token"]);
const sanitizeRecord = (record) => Object.fromEntries(Object.entries(record || {}).filter(([key]) => !secureIntegrationFields.has(key)));
const updateFields = { Order: new Set(["status"]), ServiceCall: new Set(["status"]) };
const publicEstablishmentFields = ["id", "name", "slug", "description", "logo_url", "banner_url", "primary_color", "phone", "whatsapp", "address_line", "city", "state", "opening_hours", "is_open", "storefront_enabled", "delivery_enabled", "pickup_enabled", "qr_menu_enabled", "delivery_fee_cents", "minimum_order_cents", "estimated_delivery_minutes", "delivery_zones", "payment_cash_enabled", "payment_card_enabled", "payment_pix_enabled"];

async function readLimitedBody(request, maxBytes) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size);
  } finally { reader.releaseLock(); }
}

async function handle({ request, params }) {
  try {
    const { entity } = params;
    if (!knownEntities.includes(entity)) return json({ error: "Tipo de registro inválido." }, 404);
    const user = await findUserFromRequest(request);
    const url = new URL(request.url);
    const id = url.searchParams.get("id");

    if (request.method === "GET") {
      const rawQuery = url.searchParams.get("query") || "{}";
      if (rawQuery.length > 8192) return json({ error: "Consulta muito grande." }, 413);
      let query;
      try { query = JSON.parse(rawQuery); } catch { return json({ error: "JSON da consulta invalido." }, 400); }
      const queryResult = z.record(z.string(), z.unknown()).safeParse(query);
      if (!queryResult.success) return json({ error: "Consulta invalida." }, 400);
      query = queryResult.data;
      if (entity === "User") return json({ error: "Consulte a equipe pelo endpoint autenticado de equipe." }, 403);
      if (entity === "SmartPosTerminal" && !user) return json({ error: "Não autorizado." }, 401);
       if (!user) {
         if (!publicEntities.has(entity)) return json({ error: "Não autorizado." }, 401);
         if (entity === "Plan") {
           const plans = await createEntityClient().entities.Plan.filter({ status: "active" }, { sort: "sort_order", limit: 100 });
           return json(plans.map((plan) => sanitizeRecord(plan)));
         }
        const establishmentId = query.establishment_id;
        if (entity !== "Establishment" && !establishmentId) return json({ error: "Consulta pública incompleta." }, 400);
        const publicQuery = entity === "Product" ? { ...query, available: true, delivery_enabled: true } : entity === "Category" || entity === "AddonGroup" ? { ...query, active: true } : query;
        const records = await createEntityClient().entities[entity].filter(publicQuery, {
          sort: url.searchParams.get("sort") || "-created_date",
          limit: Number(url.searchParams.get("limit") || 100),
        });
        const establishment = entity === "Establishment"
          ? records.find((row) => row.status === "active" && row.storefront_enabled !== false)
          : (await createEntityClient().entities.Establishment.filter({ id: establishmentId })).find((row) => row.status === "active" && row.storefront_enabled !== false);
        if (!establishment) return json({ error: "Estabelecimento indisponível." }, 404);
        await requireTenantAccess(createEntityClient(), { role: "public", organization_id: establishment.organization_id }, "delivery");
        if (entity === "Establishment") return json(publicEstablishmentFields.filter((field) => field in establishment).reduce((result, field) => ({ ...result, [field]: establishment[field] }), {}));
        return json(records.map((row) => {
          const fields = entity === "Product" ? ["id", "category_id", "name", "description", "image_url", "price_cents", "delivery_price_cents", "addon_group_ids", "available"]
            : entity === "Category" ? ["id", "name", "sort_order"] : ["id", "name", "min_select", "max_select", "items"];
          return Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]]));
        }));
      }
      if (ownerReadEntities.has(entity) && user.role !== "admin" && !["CLIENT_OWNER", "CLIENT_ADMIN"].includes(user.staff_role)) return json({ error: "Acesso restrito ao proprietario ou administrador do cliente." }, 403);
const moduleByEntity = { Product: "pos", Category: "pos", AddonGroup: "pos", DiningTable: "tables", Tab: "tables", Order: "pos", Payment: "pos", CashSession: "pos", SmartPosTerminal: "smartpos" };
      const tenantAccess = selfServiceReadEntities.has(entity) ? null : await requireTenantAccess(createEntityClient(), user, moduleByEntity[entity] || "");
      const stockModule = tenantAccess?.modules?.get("stock");
      const canSeeStock = user.role === "admin" || (stockModule ? stockModule.status === "active" : tenantAccess?.plan?.features?.includes("stock"));
      const client = createEntityClient({ user, serviceRole: false });
      if (id) {
        const record = sanitizeRecord(await client.entities[entity].get(id));
        if (entity === "Product" && !canManage(user)) delete record.cost_cents;
        if (entity === "Product" && !canSeeStock) { delete record.track_stock; delete record.stock_quantity; }
        if (entity === "Subscription" && !["CLIENT_OWNER", "CLIENT_ADMIN"].includes(user.staff_role) && user.role !== "admin") return json(Object.fromEntries(["id", "organization_id", "plan_id", "plan_name", "status", "billing_cycle", "current_period_end", "trial_ends_at"].filter((field) => field in record).map((field) => [field, record[field]])));
        return json(record);
      }
      const records = await client.entities[entity].filter(query, {
        sort: url.searchParams.get("sort") || "-created_date",
        limit: Number(url.searchParams.get("limit") || 100),
        skip: Number(url.searchParams.get("skip") || 0),
      });
      return json(records.map((item) => { const record = sanitizeRecord(item); if (entity === "Product" && !canManage(user)) delete record.cost_cents;
      if (entity === "Product" && !canSeeStock) { delete record.track_stock; delete record.stock_quantity; } return record; }));
    }

    if (!user) return json({ error: "Entre na sua conta para continuar." }, 401);
    const origin = request.headers.get("origin");
    if (origin) {
      const requestUrl = new URL(request.url);
      const forwardedHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
      const forwardedProto = request.headers.get("x-forwarded-proto") || requestUrl.protocol.replace(":", "");
      const trustedOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : requestUrl.origin;
      if (new URL(origin).origin !== trustedOrigin && new URL(origin).origin !== requestUrl.origin) return json({ error: "Origem inválida." }, 403);
    }
    const rawBody = await readLimitedBody(request, 131072);
    if (!rawBody) return json({ error: "Requisicao muito grande." }, 413);
    let payload;
    try { payload = JSON.parse(rawBody.toString("utf8")); } catch { return json({ error: "JSON invalido." }, 400); }
    const parsed = z.object({ action: z.enum(["create", "update", "delete"]), data: z.record(z.string(), z.unknown()).optional() }).safeParse(payload);
    if (!parsed.success) return json({ error: "Acao ou dados invalidos." }, 400);
    payload = parsed.data;
    const service = createEntityClient();
    const moduleByEntity = { DiningTable: "tables", Tab: "tables", Order: "pos", Payment: "pos", CashSession: "pos", SmartPosTerminal: "smartpos" };
    await requireTenantAccess(service, user, moduleByEntity[entity] || "");
    const client = createEntityClient({ user, serviceRole: true });
    if (serverManagedEntities.has(entity)) return json({ error: "Este registro exige uma operacao validada no servidor." }, 403);
    if (adminOnlyEntities.has(entity) && user.role !== "admin") return json({ error: "Esta ação é restrita à administração da plataforma." }, 403);
    if (payload.action === "create") {
      if (!createEntities.has(entity)) return json({ error: "Este tipo de registro nao pode ser criado por esta operacao." }, 403);
      if (!payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) return json({ error: "Invalid data." }, 400);
      const createPermission = permissionFor(entity, "create", payload.data);
      if (createPermission) await authorize(service, user, createPermission);
      const parsedData = entitySchemas[entity]?.safeParse(payload.data);
      if (!parsedData?.success) return json({ error: "Dados do registro invalidos." }, 400);
      if (entity === "Product" && !Number.isSafeInteger(parsedData.data.price_cents)) return json({ error: "Informe o preco do produto em centavos." }, 400);
      payload.data = parsedData.data;
      if (!canManage(user) || (user.role === "admin" && entity !== "Plan")) return json({ error: "Permissao insuficiente." }, 403);
      if (user.role !== "admin" && (payload.data.organization_id !== user.organization_id || payload.data.establishment_id !== user.establishment_id)) return json({ error: "Organizacao ou estabelecimento invalido." }, 403);
      if (entity === "Product" && "stock_quantity" in payload.data) return json({ error: "Use a operacao de estoque para alterar o saldo." }, 403);
      if (entity === "Product" && payload.data.track_stock) await requireTenantAccess(service, user, "stock");
      if (entity === "Plan") {
        const planInput = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(500).optional(), monthly_price_cents: z.number().int().nonnegative(), annual_price_cents: z.number().int().nonnegative(), trial_days: z.number().int().min(0).max(365), establishment_limit: z.number().int().min(1).max(10000), user_limit: z.number().int().min(1).max(100000), device_limit: z.number().int().min(1).max(100000).optional(), features: z.array(z.string().min(1).max(80)).max(100), status: z.enum(["active", "archived"]), sort_order: z.number().int().min(0).optional() }).safeParse(payload.data);
        if (!planInput.success) return json({ error: "Dados do plano invalidos." }, 400);
      }
      if (user.role === "admin" && entity !== "Plan") return json({ error: "Administradores devem usar as operacoes da plataforma." }, 403);
      const data = { ...payload.data, organization_id: user.organization_id, establishment_id: user.establishment_id };
      delete data.id; delete data.created_date; delete data.updated_date;
      return json(await client.entities[entity].create(data), 201);
    }
    if (!id) return json({ error: "Informe o id do registro." }, 400);
    const existing = await client.entities[entity].get(id);
    if (user.role !== "admin" && entity !== "Plan" && existing.organization_id !== user.organization_id)
      return json({ error: "Acesso negado." }, 403);
    if (user.role !== "admin" && existing.establishment_id && existing.establishment_id !== user.establishment_id)
      return json({ error: "Estabelecimento fora do seu acesso." }, 403);
    if (payload.action === "update") {
      if (!payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) return json({ error: "Dados inválidos." }, 400);
      if (entity === "SubscriptionInvoice") return json({ error: "Faturas só podem ser atualizadas pela operação validada no servidor." }, 403);
      if (user.role === "admin" && entity !== "Plan") return json({ error: "Administradores devem usar as operacoes da plataforma." }, 403);
      if (entity === "Establishment") {
        const safe = new Set(["name", "slug", "description", "logo_url", "banner_url", "primary_color", "phone", "whatsapp", "address_line", "city", "state", "opening_hours", "is_open", "storefront_enabled", "delivery_enabled", "pickup_enabled", "qr_menu_enabled", "delivery_fee_cents", "minimum_order_cents", "estimated_delivery_minutes", "delivery_zones", "payment_cash_enabled", "payment_card_enabled", "payment_pix_enabled", "pix_key", "pix_key_type", "pix_receiver_name", "pix_receiver_city"]);
        if (!canManage(user) || Object.keys(payload.data).some((field) => !safe.has(field))) return json({ error: "Campos de estabelecimento inválidos para esta operação." }, 403);
        if (user.role !== "admin" && existing.id !== user.establishment_id) return json({ error: "Estabelecimento fora do seu acesso." }, 403);
         const parsedEstablishment = establishmentSchema.partial().safeParse(payload.data);
         if (!parsedEstablishment.success) {
           const details = parsedEstablishment.error.issues.map((issue) => `${issue.path.join(".") || "dados"}: ${issue.message}`);
           return json({ error: `Dados do estabelecimento inválidos. ${details.join("; ")}` }, 400);
         }
         payload.data = parsedEstablishment.data;
      }
      if (entity === "User" ? (user.role !== "admin" && !["CLIENT_OWNER", "CLIENT_ADMIN"].includes(user.staff_role)) : !canManage(user)) return json({ error: "Sem permissão para alterar este registro." }, 403);
      const updatePermission = permissionFor(entity, "update", payload.data);
      if (updatePermission) await authorize(service, user, updatePermission);
      const allowedFields = updateFields[entity];
      if (allowedFields && Object.keys(payload.data || {}).some((field) => !allowedFields.has(field)))
        return json({ error: "Esse registro contém campos que só podem ser alterados por uma ação operacional do servidor." }, 403);
      if (entity === "Order" && !["PENDING", "CONFIRMED", "PREPARING", "READY", "DELIVERED", "COMPLETED", "CANCELLED"].includes(payload.data?.status))
        return json({ error: "Situação de pedido inválida." }, 400);
      if (entity === "ServiceCall" && !["OPEN", "ACKNOWLEDGED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(payload.data?.status))
        return json({ error: "Situação de chamado inválida." }, 400);
      if (entity === "Plan" && user.role !== "admin") return json({ error: "Acesso restrito ao administrador da plataforma." }, 403);
      if (entity === "Plan") {
        const planInput = z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().max(500).optional(), monthly_price_cents: z.number().int().nonnegative().optional(), annual_price_cents: z.number().int().nonnegative().optional(), trial_days: z.number().int().min(0).max(365).optional(), establishment_limit: z.number().int().min(1).max(10000).optional(), user_limit: z.number().int().min(1).max(100000).optional(), device_limit: z.number().int().min(1).max(100000).optional(), features: z.array(z.string().min(1).max(80)).max(100).optional(), status: z.enum(["active", "archived"]).optional(), sort_order: z.number().int().min(0).optional() }).strict().safeParse(payload.data);
        if (!planInput.success) return json({ error: "Dados do plano invalidos." }, 400);
      }
      const mutable = entity === "Establishment" ? null : (writableFields[entity] || updateFields[entity]);
      if (!mutable || (entity !== "Establishment" && Object.keys(payload.data).some((field) => !mutable.has(field) && !["organization_id", "establishment_id"].includes(field)))) return json({ error: "Campos nao permitidos." }, 400);
      if (entitySchemas[entity]) {
        const parsedData = entitySchemas[entity].partial().safeParse(payload.data);
        if (!parsedData.success) return json({ error: "Dados do registro invalidos." }, 400);
        payload.data = parsedData.data;
      }
      if (entity === "Product" && payload.data.track_stock !== undefined && payload.data.track_stock !== existing.track_stock && payload.data.track_stock)
        await requireTenantAccess(service, user, "stock");
      if (entity === "Product" && "stock_quantity" in payload.data) return json({ error: "Use a operacao de estoque para alterar o saldo." }, 403);
      if (user.role !== "admin" && (payload.data?.organization_id && payload.data.organization_id !== user.organization_id || payload.data?.establishment_id && payload.data.establishment_id !== user.establishment_id))
        return json({ error: "Não é permitido mover registros entre organizações ou estabelecimentos." }, 403);
      const data = { ...payload.data };
      delete data.organization_id; delete data.establishment_id;
      return json(await client.entities[entity].update(id, data));
    }
    if (payload.action === "delete") {
      if (!deleteEntities.has(entity)) return json({ error: "Este tipo de registro nao pode ser excluido por esta operacao." }, 403);
      if (user.role === "admin") return json({ error: "Administradores devem usar as operacoes da plataforma." }, 403);
      if (!canManage(user)) return json({ error: "Permissao insuficiente." }, 403);
      const deletePermission = permissionFor(entity, "delete");
      if (deletePermission) await authorize(service, user, deletePermission);
      return json(await client.entities[entity].delete(id));
    }
    return json({ error: "Acao invalida." }, 400);
  } catch (error) {
    return json({ error: error.message || "Falha ao consultar o banco." }, error.status || 500);
  }
}

export const Route = createFileRoute("/api/entities/$entity")({ server: { handlers: { GET: handle, POST: handle } } });
