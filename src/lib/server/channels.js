import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buildOrderLines, cleanLines, commitStock, deliveryQuote, orderCode, restoreStock, tabCode } from "@/lib/order-core";
import { withTransaction } from "@/lib/db.server";
import { createPixPayload } from "@/lib/server/pix-payload.server";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { requireUser } from "@/lib/auth-middleware";

async function requirePublicTenantAccess(db, organizationId, moduleKey) {
  return requireTenantAccess(db, { role: "public", organization_id: organizationId }, moduleKey);
}

const itemSchema = z.object({
  product_id: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(99),
  addons: z.array(z.string().max(80)).max(20).optional(),
  notes: z.string().max(240).optional(),
});

const publicEstablishment = (e) => ({
  id: e.id,
  name: e.name,
  slug: e.slug,
  description: e.description || "",
  logo_url: e.logo_url || "",
  banner_url: e.banner_url || "",
  primary_color: e.primary_color || "#BC4A22",
  phone: e.phone || "",
  whatsapp: e.whatsapp || "",
  address_line: e.address_line || "",
  city: e.city || "",
  state: e.state || "",
  opening_hours: e.opening_hours || "",
  is_open: e.is_open !== false,
  delivery_enabled: e.delivery_enabled !== false,
  pickup_enabled: e.pickup_enabled !== false,
  delivery_fee_cents: Number(e.delivery_fee_cents || 0),
  minimum_order_cents: Number(e.minimum_order_cents || 0),
  estimated_delivery_minutes: Number(e.estimated_delivery_minutes || 40),
  delivery_zones: (e.delivery_zones || []).map((zone) => ({
    name: zone.name,
    fee_cents: Number(zone.fee_cents || 0),
    minimum_order_cents: Number(zone.minimum_order_cents || 0),
    eta_minutes: Number(zone.eta_minutes || 0),
  })),
  payment_cash_enabled: e.payment_cash_enabled !== false,
  payment_card_enabled: e.payment_card_enabled !== false,
  payment_pix_enabled: e.payment_pix_enabled !== false,
});

const publicProduct = (p, channel) => ({
  id: p.id,
  category_id: p.category_id || "",
  name: p.name,
  description: p.description || "",
  image_url: p.image_url || "",
  price_cents:
    channel === "DELIVERY" && p.delivery_price_cents > 0
      ? Number(p.delivery_price_cents)
      : channel === "QR_MENU" && p.qr_menu_price_cents > 0
        ? Number(p.qr_menu_price_cents)
        : Number(p.price_cents || 0),
  addon_group_ids: p.addon_group_ids || [],
});

async function catalogFor(db, establishmentId, channel) {
  const [categories, products, groups] = await Promise.all([
    db.entities.Category.filter({ establishment_id: establishmentId, active: true }),
    db.entities.Product.filter({ establishment_id: establishmentId, available: true }),
    db.entities.AddonGroup.filter({ establishment_id: establishmentId, active: true }),
  ]);
  const flag = channel === "DELIVERY" ? "delivery_enabled" : "qr_menu_enabled";
  return {
    categories: categories
      .map((c) => ({ id: c.id, name: c.name, sort_order: Number(c.sort_order || 0) }))
      .sort((a, b) => a.sort_order - b.sort_order),
    products: products.filter((p) => p[flag] !== false).map((p) => publicProduct(p, channel)),
    addonGroups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      min_select: Number(g.min_select || 0),
      max_select: Number(g.max_select || 1),
      items: (g.items || []).map((i) => ({ name: i.name, price_cents: Number(i.price_cents || 0) })),
    })),
  };
}

export const getStorefront = createServerFn({ method: "POST" })
  .validator(z.object({ slug: z.string().min(1).max(60) }))
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const found = await db.entities.Establishment.filter({ slug: data.slug });
    const establishment = found[0];
    if (!establishment || establishment.status !== "active" || establishment.storefront_enabled === false) return null;
    await requirePublicTenantAccess(db, establishment.organization_id, "delivery");

    const catalog = await catalogFor(db, establishment.id, "DELIVERY");
    return { establishment: publicEstablishment(establishment), ...catalog, channel: "DELIVERY" };
  });

export const createDeliveryOrder = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug: z.string().min(1).max(60),
      items: z.array(itemSchema).min(1).max(80),
      deliveryType: z.enum(["delivery", "pickup"]),
      neighborhood: z.string().max(80).optional(),
      address: z.string().max(240).optional(),
      customerName: z.string().min(2).max(80),
      customerPhone: z.string().min(8).max(30),
      paymentMethod: z.enum(["pix", "credit", "debit", "cash"]),
      notes: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const found = await db.entities.Establishment.filter({ slug: data.slug });
    const establishment = found[0];
    if (!establishment || establishment.status !== "active" || establishment.storefront_enabled === false || establishment.is_open === false)
      throw Object.assign(new Error("Este estabelecimento não está recebendo pedidos agora."), { status: 400 });
    if (data.deliveryType === "delivery" && establishment.delivery_enabled === false)
      throw Object.assign(new Error("Delivery desativado neste estabelecimento."), { status: 400 });
    if (data.deliveryType === "pickup" && establishment.pickup_enabled === false)
      throw Object.assign(new Error("Retirada desativada neste estabelecimento."), { status: 400 });
    if (data.deliveryType === "delivery" && !data.address)
      throw Object.assign(new Error("Informe o endereço de entrega."), { status: 400 });

    await requirePublicTenantAccess(db, establishment.organization_id, "delivery");
    return withTransaction(async (db) => {
    const currentEstablishment = await db.entities.Establishment.get(establishment.id);
    await requirePublicTenantAccess(db, currentEstablishment.organization_id, "delivery");
    if (currentEstablishment.status !== "active" || currentEstablishment.storefront_enabled === false || currentEstablishment.is_open === false || (data.deliveryType === "delivery" && currentEstablishment.delivery_enabled === false) || (data.deliveryType === "pickup" && currentEstablishment.pickup_enabled === false))
      throw Object.assign(new Error("Loja iFood indisponível para esse tipo de pedido."), { status: 400 });
    const { lines, subtotalCents } = await buildOrderLines(db, {
      establishmentId: establishment.id,
      channel: "DELIVERY",
      rawItems: data.items,
    });

    const quote = deliveryQuote(currentEstablishment, {
      deliveryType: data.deliveryType,
      neighborhood: data.neighborhood,
      subtotalCents,
    });

    const order = await db.entities.Order.create({
      organization_id: currentEstablishment.organization_id,
      establishment_id: currentEstablishment.id,
      code: orderCode(),
      channel: "DELIVERY",
      status: "PENDING",
      payment_status: "PENDING",
      delivery_type: data.deliveryType,
      items: cleanLines(lines),
      subtotal_cents: subtotalCents,
      delivery_fee_cents: quote.feeCents,
      discount_cents: 0,
      total_cents: subtotalCents + quote.feeCents,
      paid_cents: 0,
      customer_name: data.customerName,
      customer_phone: data.customerPhone,
      delivery_address: data.deliveryType === "delivery" ? data.address : "Retirada no balcão",
      delivery_neighborhood: data.neighborhood || "",
      payment_method: data.paymentMethod,
      notes: data.notes || "",
      access_token: crypto.randomUUID(),
      created_by_name: data.customerName,
    });

    await commitStock(db, lines);

    return {
      id: order.id,
      code: order.code,
      accessToken: order.access_token,
      totalCents: order.total_cents,
      etaMinutes: quote.etaMinutes,
    };
    });
  });

export const getOrderByToken = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(8).max(80) }))
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const found = await db.entities.Order.filter({ access_token: data.token });
    const order = found[0];
    if (!order) return null;
    const establishment = await db.entities.Establishment.get(order.establishment_id).catch(() => null);
    return {
      code: order.code,
      status: order.status,
      paymentStatus: order.payment_status,
      deliveryType: order.delivery_type,
      items: order.items || [],
      subtotalCents: Number(order.subtotal_cents || 0),
      deliveryFeeCents: Number(order.delivery_fee_cents || 0),
      totalCents: Number(order.total_cents || 0),
      createdAt: order.created_date,
      customerName: order.customer_name,
      address: order.delivery_address,
      establishmentName: establishment?.name || "",
      establishmentPhone: establishment?.phone || "",
    };
  });

async function tableContext(db, token) {
  const tables = await db.entities.DiningTable.filter({ qr_token: token });
  const table = tables[0];
  if (!table || table.qr_revoked) return null;
  const establishment = await db.entities.Establishment.get(table.establishment_id);
  if (!establishment || establishment.organization_id !== table.organization_id || establishment.status !== "active" || establishment.is_open === false || establishment.qr_menu_enabled === false) return null;
  await requirePublicTenantAccess(db, establishment.organization_id, "qr_menu");

  const openTabs = await db.entities.Tab.filter({ table_id: table.id, status: "open" });
  let tab = openTabs[0];
  if (!tab) {
    tab = await db.entities.Tab.create({
      organization_id: table.organization_id,
      establishment_id: table.establishment_id,
      table_id: table.id,
      table_label: table.label,
      code: tabCode(),
      status: "open",
      subtotal_cents: 0,
      paid_cents: 0,
      session_token: crypto.randomUUID(),
      opened_at: new Date().toISOString(),
    });
    await db.entities.DiningTable.update(table.id, { status: "occupied" });
  }
  return { table, establishment, tab };
}

export const getMenuSession = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(8).max(80) }))
  .handler(async ({ data }) => {
    return withTransaction(async (db) => {
    const ctx = await tableContext(db, data.token);
    if (!ctx) return null;
    const { table, establishment, tab } = ctx;

    const [catalog, orders, calls] = await Promise.all([
      catalogFor(db, establishment.id, "QR_MENU"),
      db.entities.Order.filter({ tab_id: tab.id }, { sort: "-created_date", limit: 40 }),
      db.entities.ServiceCall.filter({ table_id: table.id, status: { $in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } }),
    ]);

    return {
      establishment: publicEstablishment(establishment),
      table: { id: table.id, label: table.label },
      tab: {
        id: tab.id,
        code: tab.code,
        subtotalCents: Number(tab.subtotal_cents || 0),
        paidCents: Number(tab.paid_cents || 0),
        dueCents: Math.max(0, Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0)),
      },
      orders: orders.map((o) => ({
        id: o.id,
        code: o.code,
        status: o.status,
        payment_status: o.payment_status,
        total_cents: Number(o.total_cents || 0),
        items: o.items || [],
        created_date: o.created_date,
        estimated_minutes: Number(o.estimated_minutes || establishment.estimated_preparation_minutes || 30),
        ready_at: o.ready_at || "",
      })),
      calls: calls.map((c) => ({ id: c.id, type: c.type, status: c.status })),
      ...catalog,
    };
    });
  });

export const createTableOrder = createServerFn({ method: "POST" })
  .validator(
    z.object({
      token: z.string().min(8).max(80),
      items: z.array(itemSchema).min(1).max(80),
      customerName: z.string().max(80).optional(),
      notes: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    return withTransaction(async (db) => {
    const ctx = await tableContext(db, data.token);
    if (!ctx) throw Object.assign(new Error("Esta mesa não está disponível para pedidos."), { status: 400 });
    const { table, establishment, tab } = ctx;

    const { lines, subtotalCents } = await buildOrderLines(db, {
      establishmentId: establishment.id,
      channel: "QR_MENU",
      rawItems: data.items,
    });

    const order = await db.entities.Order.create({
      organization_id: establishment.organization_id,
      establishment_id: establishment.id,
      code: orderCode(),
      channel: "QR_MENU",
      status: "CONFIRMED",
      payment_status: "PENDING",
      delivery_type: "dine_in",
      tab_id: tab.id,
      table_label: table.label,
      items: cleanLines(lines),
      subtotal_cents: subtotalCents,
      delivery_fee_cents: 0,
      discount_cents: 0,
      total_cents: subtotalCents,
      paid_cents: 0,
      estimated_minutes: Number(establishment.estimated_preparation_minutes || 30),
      ready_at: "",
      customer_name: data.customerName || "",
      notes: data.notes || "",
      access_token: crypto.randomUUID(),
      created_by_name: data.customerName || "Cliente da mesa",
    });

    await commitStock(db, lines);
    await db.entities.Tab.update(tab.id, {
      subtotal_cents: Number(tab.subtotal_cents || 0) + subtotalCents,
    });

    return { id: order.id, code: order.code, totalCents: subtotalCents };
    });
  });

export const requestService = createServerFn({ method: "POST" })
  .validator(
    z.object({
      token: z.string().min(8).max(80),
      type: z.enum(["waiter", "bill", "water", "cutlery", "cleaning", "other"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    return withTransaction(async (tx) => {
      const ctx = await tableContext(tx, data.token);
      if (!ctx) throw Object.assign(new Error("Table unavailable."), { status: 400 });
      const { table } = ctx;
      await tx.entities.ServiceCall.create({ organization_id: table.organization_id, establishment_id: table.establishment_id, table_id: table.id, table_label: table.label, type: data.type, status: "OPEN" });
      return { ok: true };
    });
  });

export const requestTablePayment = createServerFn({ method: "POST" })
  .validator(z.object({
    token: z.string().min(8).max(80),
    method: z.enum(["pix", "credit", "cash"]),
    splitCount: z.number().int().min(1).max(50).default(1),
  }))
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    return withTransaction(async (tx) => {
      const ctx = await tableContext(tx, data.token);
      if (!ctx) throw Object.assign(new Error("Table unavailable."), { status: 400 });
      const { table, tab, establishment } = ctx;
      const totalCents = Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0);
      if (!Number.isSafeInteger(totalCents) || totalCents < 0) throw Object.assign(new Error("Invalid tab total."), { status: 400 });
      const splitCount = data.splitCount;
      const amountCents = Math.floor(totalCents / splitCount);
      if (!Number.isSafeInteger(amountCents) || amountCents < 1) throw Object.assign(new Error("Each split must be at least one cent."), { status: 400 });
      const requestId = crypto.randomUUID();
      const payload = data.method === "pix" ? createPixPayload({ key: establishment.pix_key, amountCents, merchantName: establishment.pix_receiver_name || establishment.name, merchantCity: establishment.pix_receiver_city || establishment.city, txid: requestId.replace(/-/g, "").slice(0, 25) }) : null;
      await tx.entities.Payment.create({ organization_id: table.organization_id, establishment_id: establishment.id, tab_id: tab.id, amount_cents: amountCents, currency: "BRL", method: data.method, provider: "manual", status: "PENDING", idempotency_key: requestId });
      if (data.method !== "pix") await tx.entities.ServiceCall.create({ organization_id: table.organization_id, establishment_id: establishment.id, table_id: table.id, table_label: table.label, type: "waiter", status: "OPEN", notes: `Payment ${data.method}: amount ${amountCents} cents.` });
      return { ok: true, status: "PENDING", amountCents, splitCount, pixPayload: payload, requestId };
    });
  });

export const getStorefrontPreview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ establishmentId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const user = await db.entities.User.get(context.user.id);
    const establishment = await db.entities.Establishment.get(data.establishmentId).catch(() => null);
    if (!establishment || !user?.organization_id || establishment.organization_id !== user.organization_id || (user.staff_role !== "CLIENT_OWNER" && user.staff_role !== "CLIENT_ADMIN" && user.staff_role !== "MANAGER" && user.role !== "admin")) throw Object.assign(new Error("Forbidden."), { status: 403 });
    const catalog = await catalogFor(db, establishment.id, "DELIVERY");
    return { establishment: publicEstablishment(establishment), ...catalog, channel: "DELIVERY" };
  });
