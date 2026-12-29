import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { slugify } from "@/lib/format";
import { withTransaction } from "@/lib/db.server";
import { assertTenantLimitInTransaction } from "@/lib/server/entitlements.server";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const DAY = 86400000;
const normalizeInvoiceStatus = (value) => {
  const status = String(value || "").trim().toLowerCase();
  if (["open", "ativa", "active"].includes(status)) return "pending";
  if (["concluida", "concluída", "paga"].includes(status)) return "paid";
  if (["canceled", "removida_pelo_usuario_recebedor"].includes(status)) return "cancelled";
  if (["vencida", "expired"].includes(status)) return "overdue";
  return status;
};

async function requirePlatformAdmin(service, userId) {
  const me = await service.entities.User.get(userId);
  if (!me || me.role !== "admin") throw fail("Acesso restrito à equipe do MesaOS.", 403);
  return me;
}

async function audit(service, actor, payload) {
  await service.entities.PlatformAuditLog.create({
    actor_email: actor.email,
    actor_id: actor.id,
    ...payload,
  });
}

export const createClientOrganization = createServerFn({ method: "POST" })
  .validator(
    z.object({
      legalName: z.string().min(2).max(120),
      document: z.string().max(30).optional(),
      email: z.string().email().max(120),
      phone: z.string().max(30).optional(),
      establishmentName: z.string().min(2).max(120),
      city: z.string().max(80).optional(),
      planId: z.string().min(1).max(64),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    const plan = await service.entities.Plan.get(data.planId);
    if (!plan || plan.status === "archived") throw fail("Plano comercial indisponivel.", 404);
    if (Number(plan.establishment_limit || 0) < 1 || Number(plan.user_limit || 0) < 1) throw fail("Os limites do plano nao permitem provisionar uma organizacao.", 409);
    return withTransaction(async (tx) => {

    const organization = await tx.entities.Organization.create({
      organization_id: "pending",
      legal_name: data.legalName,
      trade_name: data.legalName,
      document: data.document || "",
      email: data.email,
      phone: data.phone || "",
      status: "active",
    });
    await tx.entities.Organization.update(organization.id, { organization_id: organization.id });

    const base = slugify(data.establishmentName) || "restaurante";
    let slug = base;
    let attempt = 1;
    while ((await tx.entities.Establishment.filter({ slug })).length > 0) slug = `${base}-${attempt++}`;

    const establishment = await tx.entities.Establishment.create({
      organization_id: organization.id,
      name: data.establishmentName,
      slug,
      city: data.city || "",
      primary_color: "#BC4A22",
      is_open: true,
      status: "active",
      storefront_enabled: true,
      delivery_enabled: true,
      pickup_enabled: true,
      qr_menu_enabled: true,
      delivery_zones: [],
    });

    const trialDays = Number(plan.trial_days ?? 14);
    const start = new Date();
    const trialEnd = new Date(start.getTime() + trialDays * DAY);

    const subscription = await tx.entities.Subscription.create({
      organization_id: organization.id,
      organization_name: data.legalName,
      plan_id: plan.id,
      plan_name: plan.name,
      status: "TRIALING",
      billing_cycle: "monthly",
      amount_cents: Number(plan.monthly_price_cents || 0),
      provider: "manual",
      started_at: start.toISOString(),
      current_period_start: start.toISOString(),
      current_period_end: trialEnd.toISOString(),
      next_billing_at: trialEnd.toISOString(),
      trial_ends_at: trialEnd.toISOString(),
    });

    await tx.entities.Category.create({
      organization_id: organization.id,
      establishment_id: establishment.id,
      name: "Geral",
      sort_order: 0,
      active: true,
    });

    let ownerAssigned = false;
    const users = await tx.entities.User.filter({ email: data.email.toLowerCase() }, { limit: 1 });
    const owner = users[0];
    if (owner) {
      if (owner.organization_id && owner.organization_id !== organization.id)
        throw fail("O e-mail informado já está vinculado a outra organização.", 409);
      await tx.entities.User.update(owner.id, {
        organization_id: organization.id,
        establishment_id: establishment.id,
        staff_role: "CLIENT_OWNER",
      });
      ownerAssigned = true;
    }

    await audit(tx, actor, {
      organization_id: organization.id,
      action: "CLIENT_CREATED",
      resource_type: "Organization",
      resource_id: organization.id,
      metadata: `${data.legalName} · plano ${plan.name} · responsável ${data.email}`,
    });

    return { organizationId: organization.id, establishmentId: establishment.id, slug, subscriptionId: subscription.id, ownerAssigned };
    });
  });
export const updateOrganization = createServerFn({ method: "POST" })
  .validator(z.object({
    organizationId: z.string().min(1).max(64),
    legalName: z.string().min(2).max(120),
    document: z.string().max(30).optional(),
    email: z.string().email().max(120),
    phone: z.string().max(30).optional(),
  }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    return withTransaction(async (tx) => {
      const organization = await tx.entities.Organization.get(data.organizationId);
      const updated = await tx.entities.Organization.update(data.organizationId, { legal_name: data.legalName, trade_name: data.legalName, document: data.document || "", email: data.email, phone: data.phone || "" });
      await audit(tx, actor, { organization_id: data.organizationId, action: "ORGANIZATION_UPDATED", resource_type: "Organization", resource_id: data.organizationId, metadata: "Organization profile updated in platform portal." });
      return updated;
    });
  });

export const createEstablishment = createServerFn({ method: "POST" })
  .validator(
    z.object({
      organizationId: z.string().min(1).max(64),
      name: z.string().min(2).max(120),
      city: z.string().max(80).optional(),
      phone: z.string().max(30).optional(),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    const organization = await service.entities.Organization.get(data.organizationId);
    if (!organization) throw fail("Organização não encontrada.", 404);

    return withTransaction(async (tx, connection) => {
    await tx.entities.Organization.get(organization.id);
    await assertTenantLimitInTransaction(tx, connection, organization.id, "establishment_limit", 1);
    const base = slugify(data.name) || "restaurante";
    let slug = base;
    let attempt = 1;
    while ((await tx.entities.Establishment.filter({ slug })).length > 0) slug = `${base}-${attempt++}`;

    const establishment = await tx.entities.Establishment.create({
      organization_id: organization.id,
      name: data.name,
      slug,
      city: data.city || "",
      phone: data.phone || "",
      primary_color: "#BC4A22",
      is_open: true,
      status: "active",
      storefront_enabled: true,
      delivery_enabled: true,
      pickup_enabled: true,
      qr_menu_enabled: true,
      delivery_zones: [],
    });

    await audit(tx, actor, {
      organization_id: organization.id,
      action: "ESTABLISHMENT_CREATED",
      resource_type: "Establishment",
      resource_id: establishment.id,
      metadata: `Estabelecimento ${data.name} cadastrado`,
    });

    return establishment;
    });
  });export const deleteOrganization = createServerFn({ method: "POST" })
  .validator(z.object({ organizationId: z.string().min(1).max(64), confirmation: z.literal("EXCLUIR") }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    if (data.organizationId === actor.organization_id) throw fail("Nao  possivel excluir a propria organizacao.", 400);
    const exists = await service.entities.Organization.get(data.organizationId).catch(() => null);
    if (!exists) throw fail("Organizacao nao encontrada.", 404);
    return withTransaction(async (tx) => {
      const entities = ["OrganizationModule", "IntegrationEvent", "IntegrationProductMapping", "SmartPosTerminal", "DeliveryIntegration", "SubscriptionInvoice", "Payment", "CashSession", "ServiceCall", "Order", "Tab", "DiningTable", "Product", "AddonGroup", "Category", "Subscription", "User", "Establishment", "Organization"];
      for (const entity of entities) {
        while (true) {
          const records = await tx.entities[entity].filter({ organization_id: data.organizationId }, { limit: 500 });
          if (!records.length) break;
          for (const record of records) await tx.entities[entity].delete(record.id);
        }
      }
      await audit(tx, actor, { organization_id: data.organizationId, action: "ORGANIZATION_DELETED", resource_type: "Organization", resource_id: data.organizationId, metadata: "Organizacao excluida pelo portal central." });
      return { ok: true };
    });
  });

export const setOrganizationStatus = createServerFn({ method: "POST" })
  .validator(z.object({ organizationId: z.string().min(1).max(64), status: z.enum(["active", "suspended", "cancelled"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    return withTransaction(async (tx) => {
      const organization = await tx.entities.Organization.get(data.organizationId);
      await tx.entities.Organization.update(organization.id, { status: data.status });
      const establishments = await tx.entities.Establishment.filter({ organization_id: organization.id });
      for (const establishment of establishments) {
        const status = data.status === "active" ? (establishment.status_before_org_suspension || "active") : "suspended";
        await tx.entities.Establishment.update(establishment.id, data.status === "active"
          ? { status, status_before_org_suspension: "" }
          : { status_before_org_suspension: establishment.status === "active" ? "active" : establishment.status_before_org_suspension || "suspended", status });
      }
      const subscriptions = await tx.entities.Subscription.filter({ organization_id: organization.id });
      const subscription = subscriptions[0];
      if (subscription) {
        if (data.status === "cancelled") {
          await tx.entities.Subscription.update(subscription.id, { status: "CANCELLED", cancelled_at: new Date().toISOString(), status_before_org_suspension: "" });
        } else if (data.status === "suspended" && ["ACTIVE", "TRIALING"].includes(subscription.status)) {
          await tx.entities.Subscription.update(subscription.id, { status_before_org_suspension: subscription.status, status: "SUSPENDED" });
        } else if (data.status === "active" && subscription.status === "SUSPENDED" && subscription.status_before_org_suspension) {
          await tx.entities.Subscription.update(subscription.id, { status: subscription.status_before_org_suspension, status_before_org_suspension: "" });
        }
      }
      await audit(tx, actor, { organization_id: organization.id, action: `ORGANIZATION_${data.status.toUpperCase()}`, resource_type: "Organization", resource_id: organization.id, metadata: `Situacao alterada para ${data.status}` });
      return { ok: true };
    });
  });

export const listPlatformAddons = createServerFn({ method: "POST" })
  .validator(z.object({ status: z.enum(["pending", "active", "rejected", "cancelled"]).optional() }).optional())
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    await requirePlatformAdmin(service, context.user.id);
    return service.entities.PlanAddon.filter(data?.status ? { status: data.status } : {}, { sort: "-created_date", limit: 500 });
  });

export const setPlanAddonStatus = createServerFn({ method: "POST" })
  .validator(z.object({ addonId: z.string().min(1).max(64), status: z.enum(["active", "rejected", "cancelled"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    const addon = await service.entities.PlanAddon.get(data.addonId);
    if (!addon) throw fail("Add-on não encontrado.", 404);
    const result = await service.entities.PlanAddon.update(data.addonId, { status: data.status, approved_at: data.status === "active" ? new Date().toISOString() : null, approved_by: actor.id });
    await audit(service, actor, { action: data.status === "active" ? "PLAN_ADDON_APPROVED" : "PLAN_ADDON_REJECTED", resource_type: "PlanAddon", resource_id: data.addonId, organization_id: addon.organization_id, metadata: `${addon.addon_key || "addon"}: ${addon.quantity || 0}` });
    return result;
  });

const planInput = z.object({ name: z.string().min(2).max(80), description: z.string().max(240).optional(), monthly_price_cents: z.number().int().min(0).max(100000000), annual_price_cents: z.number().int().min(0).max(100000000), trial_days: z.number().int().min(0).max(365), establishment_limit: z.number().int().min(1).max(10000), user_limit: z.number().int().min(1).max(100000), device_limit: z.number().int().min(0).max(100000).optional(), features: z.array(z.string().min(1).max(60)).max(100), status: z.enum(["active", "archived", "draft"]), sort_order: z.number().int().min(0).max(10000) });

export const savePlatformPlan = createServerFn({ method: "POST" }).validator(z.object({ id: z.string().max(64).optional(), plan: planInput })).middleware([requireUser]).handler(async ({ data, context }) => {
  const service = context.getDatabase();
  const actor = await requirePlatformAdmin(service, context.user.id);
  const payload = { ...data.plan, device_limit: data.plan.device_limit ?? 1 };
  const result = data.id ? await service.entities.Plan.update(data.id, payload) : await service.entities.Plan.create({ id: crypto.randomUUID(), ...payload });
  await audit(service, actor, { action: data.id ? "PLAN_UPDATED" : "PLAN_CREATED", resource_type: "Plan", resource_id: result.id, metadata: JSON.stringify({ name: payload.name, features: payload.features }) });
  return result;
});

export const setSubscriptionStatus = createServerFn({ method: "POST" })
  .validator(z.object({
    subscriptionId: z.string().min(1).max(64),
    status: z.enum(["TRIALING", "ACTIVE", "PENDING", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]),
    reason: z.string().max(240).optional(),
  }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    return withTransaction(async (tx) => {
      const subscription = await tx.entities.Subscription.get(data.subscriptionId);
      const now = new Date();
      const patch = { status: data.status };
      if (data.status === "CANCELLED") patch.cancelled_at = now.toISOString();
      if (["TRIALING", "ACTIVE"].includes(data.status)) {
        patch.cancelled_at = "";
        if (data.status === "TRIALING") {
          const plan = await tx.entities.Plan.get(subscription.plan_id).catch(() => null);
          const trialEnd = new Date(now.getTime() + Number(plan?.trial_days ?? 14) * DAY);
          patch.current_period_start = now.toISOString();
          patch.current_period_end = trialEnd.toISOString();
          patch.trial_ends_at = trialEnd.toISOString();
        }
        if (data.status === "ACTIVE") {
          const end = new Date(now);
          end.setMonth(end.getMonth() + (subscription.billing_cycle === "annual" ? 12 : 1));
          patch.current_period_start = now.toISOString();
          patch.current_period_end = end.toISOString();
          patch.next_billing_at = end.toISOString();
        }
      }
      await tx.entities.Subscription.update(subscription.id, patch);
      const hasAccess = ["TRIALING", "ACTIVE"].includes(data.status);
      await tx.entities.Organization.update(subscription.organization_id, { status: hasAccess ? "active" : "suspended" });
      const establishments = await tx.entities.Establishment.filter({ organization_id: subscription.organization_id });
      for (const establishment of establishments)
        await tx.entities.Establishment.update(establishment.id, { status: hasAccess ? (establishment.status_before_org_suspension || "active") : "suspended", status_before_org_suspension: hasAccess ? "" : (establishment.status === "active" ? "active" : establishment.status_before_org_suspension || "suspended") });
      await audit(tx, actor, { organization_id: subscription.organization_id, action: "SUBSCRIPTION_STATUS_CHANGED", resource_type: "Subscription", resource_id: subscription.id, metadata: `${subscription.status} -> ${data.status}${data.reason ? ` - ${data.reason}` : ""}` });
      return { ok: true };
    });
  });


export const createSubscriptionInvoice = createServerFn({ method: "POST" })
  .validator(z.object({ subscriptionId: z.string().min(1).max(64), amountCents: z.number().int().min(1).max(1000000000), dueAt: z.string().datetime() }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    return withTransaction(async (tx) => {
      const subscription = await tx.entities.Subscription.get(data.subscriptionId);
      if (subscription.status === "CANCELLED") throw fail("A cancelled subscription cannot receive a new invoice.", 409);
      const invoice = await tx.entities.SubscriptionInvoice.create({ organization_id: subscription.organization_id, subscription_id: subscription.id, reference: `Subscription ${subscription.plan_name || ""}`.trim(), amount_cents: data.amountCents, currency: "BRL", status: "pending", due_at: data.dueAt });
      await audit(tx, actor, { organization_id: subscription.organization_id, action: "INVOICE_CREATED", resource_type: "SubscriptionInvoice", resource_id: invoice.id, metadata: `Invoice ${data.amountCents} cents; due ${data.dueAt}` });
      return invoice;
    });
  });

export const registerInvoicePayment = createServerFn({ method: "POST" })
  .validator(z.object({ invoiceId: z.string().min(1).max(64), method: z.enum(["pix", "credit", "debit", "boleto", "manual"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const actor = await requirePlatformAdmin(service, context.user.id);
    return withTransaction(async (tx) => {
      const invoice = await tx.entities.SubscriptionInvoice.get(data.invoiceId);
      const invoiceStatus = normalizeInvoiceStatus(invoice.status);
      if (invoiceStatus === "paid") return { ok: true, alreadyPaid: true };
      const subscription = await tx.entities.Subscription.get(invoice.subscription_id).catch(() => null);
      if (!subscription || subscription.organization_id !== invoice.organization_id) throw fail("Invoice subscription does not match its organization.", 409);
      if (subscription.status === "CANCELLED") throw fail("A cancelled subscription cannot be reactivated by paying this invoice.", 409);
      if (!["pending", "overdue"].includes(invoiceStatus)) throw fail("This invoice cannot be marked as paid.", 409);
      const paidAt = new Date();
      await tx.entities.SubscriptionInvoice.update(invoice.id, { status: "paid", paid_at: paidAt.toISOString(), payment_method: data.method });
      if (subscription) {
        const planId = invoice.requested_plan_id || subscription.plan_id;
        const plan = invoice.requested_plan_id ? await tx.entities.Plan.get(planId) : null;
        if (plan && plan.status === "archived") throw fail("O plano desta fatura foi arquivado; selecione outro plano antes de registrar o pagamento.", 409);
        const billingCycle = invoice.requested_billing_cycle || subscription.billing_cycle || "monthly";
        const start = new Date(Math.max(paidAt.getTime(), Date.parse(subscription.current_period_end || "") || 0));
        const end = new Date(start);
        end.setMonth(end.getMonth() + (billingCycle === "annual" ? 12 : 1));
        await tx.entities.Subscription.update(subscription.id, {
          ...(plan ? { plan_id: plan.id, plan_name: plan.name, billing_cycle: billingCycle, amount_cents: invoice.amount_cents } : {}),
          status: "ACTIVE", current_period_start: start.toISOString(), current_period_end: end.toISOString(), next_billing_at: end.toISOString(), trial_ends_at: "", status_before_org_suspension: "",
        });
        await tx.entities.Organization.update(invoice.organization_id, { status: "active" });
        const establishments = await tx.entities.Establishment.filter({ organization_id: invoice.organization_id });
        for (const establishment of establishments)
          await tx.entities.Establishment.update(establishment.id, { status: establishment.status_before_org_suspension || "active", status_before_org_suspension: "" });
      }
      await audit(tx, actor, { organization_id: invoice.organization_id, action: "INVOICE_PAID", resource_type: "SubscriptionInvoice", resource_id: invoice.id, metadata: `Pagamento registrado (${data.method})` });
      return { ok: true };
    });
  });
