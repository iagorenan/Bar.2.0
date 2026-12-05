import { fail } from "@/lib/server/fail";

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["ACTIVE", "TRIALING"]);

function isFuture(value) {
  if (!value) return true;
  const time = Date.parse(value);
  return Number.isFinite(time) && time > Date.now();
}

export async function getTenantEntitlements(db, organizationId) {
  const organization = await db.entities.Organization.get(organizationId).catch(() => null);
  if (!organization) return { organization: null, subscription: null, plan: null, modules: new Map(), allowed: false, reason: "Organização não encontrada." };
  const subscriptions = await db.entities.Subscription.filter({ organization_id: organizationId }, { limit: 2 });
  const subscription = subscriptions[0] || null;
  const plan = subscription?.plan_id ? await db.entities.Plan.get(subscription.plan_id).catch(() => null) : null;
  const modules = await db.entities.OrganizationModule.filter({ organization_id: organizationId });
  const accessAllowed = organization.status === "active"
    && subscription
    && plan
    && ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status)
    && isFuture(subscription.current_period_end)
    && (subscription.status !== "TRIALING" || isFuture(subscription.trial_ends_at || subscription.current_period_end));
  const reason = !organization || organization.status !== "active" ? "Organization unavailable or suspended."
    : !subscription ? "Organization has no subscription."
      : !plan ? "Subscription plan is unavailable."
        : !ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status) ? "Subscription does not grant operational access."
          : !isFuture(subscription.current_period_end) ? "Subscription period has ended."
            : subscription.status === "TRIALING" && !isFuture(subscription.trial_ends_at || subscription.current_period_end) ? "Trial period has ended." : "";
  return {
    organization, subscription, plan, modules: new Map(modules.map((item) => [item.module_key, item])),
    allowed: Boolean(accessAllowed),
    reason,
  };
}

export async function requireTenantAccess(db, user, moduleKey = "") {
  if (user?.role === "admin") return { organization: null, subscription: null, plan: null, module: null, modules: new Map() };
  if (!user?.organization_id) throw fail("Sua conta não está vinculada a uma organização.", 403);
  const entitlements = await getTenantEntitlements(db, user.organization_id);
  if (!entitlements.allowed) throw fail(entitlements.reason, 403);
  let module = null;
  if (moduleKey) {
    const explicit = entitlements.modules.get(moduleKey);
    const includedInPlan = Array.isArray(entitlements.plan?.features) && entitlements.plan.features.includes(moduleKey);
    const enabled = explicit ? explicit.status === "active" : includedInPlan;
    if (!enabled) throw fail("Este módulo não está liberado no plano da organização.", 403);
    module = explicit || { module_key: moduleKey, status: "active", source: "plan" };
  }
  return { organization: entitlements.organization, subscription: entitlements.subscription, plan: entitlements.plan, module, modules: entitlements.modules };
}

export const SMARTPOS_ADDON_KEY = "smartpos_terminal";
export const SMARTPOS_ADDON_PRICE_CENTS = 3000;

export async function getSmartPosLimit(db, organizationId) {
  const entitlements = await getTenantEntitlements(db, organizationId);
  if (!entitlements.allowed) throw fail(entitlements.reason, 403);
  const included = Math.max(0, Number(entitlements.plan?.device_limit ?? 0));
  const addons = await db.entities.PlanAddon.filter({ organization_id: organizationId, addon_key: SMARTPOS_ADDON_KEY, status: "active" });
  const extra = addons.reduce((total, addon) => total + Math.max(0, Number(addon.quantity || 0)), 0);
  return { included, extra, total: included + extra, addonPriceCents: SMARTPOS_ADDON_PRICE_CENTS };
}

export async function assertTenantLimit(db, organizationId, limitName, attemptedCount) {
  const entitlements = await getTenantEntitlements(db, organizationId);
  if (!entitlements.allowed) throw fail(entitlements.reason, 403);
  const limit = Number(entitlements.plan?.[limitName] ?? 0);
  if (!Number.isFinite(limit) || limit < 0) throw fail("Limite do plano invalido.", 403);
  if (attemptedCount > limit) throw fail(`O limite do plano (${limit}) foi atingido. Altere o plano para continuar.`, 409);
  return limit;
}
