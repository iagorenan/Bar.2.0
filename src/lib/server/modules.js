import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireTenantAccess, getTenantEntitlements } from "@/lib/server/entitlements";
import { withTransaction } from "@/lib/db.server";
import { MODULE_CATALOG } from "@/lib/server/module-catalog";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const isPlatformAdmin = (user) => user?.role === "admin";

async function contextFor(context) {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user || (!user.organization_id && !isPlatformAdmin(user))) throw fail("Conta sem organizacao vinculada.", 403);
  return { db, user, organizationId: user.organization_id || "" };
}

export async function getOrganizationModule(db, organizationId, moduleKey) {
  const rows = await db.entities.OrganizationModule.filter({ organization_id: organizationId, module_key: moduleKey }, { limit: 1 });
  return rows[0] || null;
}

export async function organizationHasModule(db, organizationId, moduleKey) {
  const entitlements = await getTenantEntitlements(db, organizationId);
  const explicit = entitlements.modules.get(moduleKey);
  return entitlements.allowed && (explicit ? explicit.status === "active" : entitlements.plan?.features?.includes(moduleKey) === true);
}

export async function requireOrganizationModule(context, moduleKey) {
  const { db, user, organizationId } = await contextFor(context);
  const entitlements = await requireTenantAccess(db, user, moduleKey);
  return { db, user, organizationId, module: entitlements.module };
}

export const listAvailableModules = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db, user, organizationId } = await contextFor(context);
    const entitlements = await getTenantEntitlements(db, organizationId);
    return MODULE_CATALOG.map((item) => {
      const access = entitlements.modules.get(item.key);
      const includedInPlan = Array.isArray(entitlements.plan?.features) && entitlements.plan.features.includes(item.key);
      const enabled = entitlements.allowed && (access ? access.status === "active" : includedInPlan);
      return { ...item, status: enabled ? "active" : access?.status || "locked", source: access?.source || (includedInPlan ? "plan" : ""), enabledAt: access?.enabled_at || "" };
    });
  });

export const setOrganizationModule = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ organizationId: z.string().min(1), moduleKey: z.string().min(1), status: z.enum(["active", "paused", "revoked"]), notes: z.string().max(500).optional() }))
  .handler(async ({ data, context }) => {
    const { db, user } = await contextFor(context);
    if (!isPlatformAdmin(user)) throw fail("Somente o administrador SaaS pode liberar módulos.", 403);
    if (!MODULE_CATALOG.some((item) => item.key === data.moduleKey)) throw fail("Módulo inválido.", 400);
    const organization = await db.entities.Organization.get(data.organizationId).catch(() => null);
    if (!organization) throw fail("Organizacao nao encontrada.", 404);
    return withTransaction(async (tx) => {
      await tx.entities.Organization.get(data.organizationId);
      const existing = await tx.entities.OrganizationModule.filter({ organization_id: data.organizationId, module_key: data.moduleKey }, { limit: 1 });
      const fields = { organization_id: data.organizationId, module_key: data.moduleKey, status: data.status, source: "manual", enabled_by: user.id, enabled_at: data.status === "active" ? new Date().toISOString() : existing[0]?.enabled_at || "", notes: data.notes || "" };
      const result = existing[0] ? await tx.entities.OrganizationModule.update(existing[0].id, fields) : await tx.entities.OrganizationModule.create(fields);
      await tx.entities.PlatformAuditLog.create({ organization_id: data.organizationId, actor_email: user.email, actor_id: user.id, action: "ORGANIZATION_MODULE_CHANGED", resource_type: "OrganizationModule", resource_id: result.id, metadata: `${data.moduleKey}: ${data.status}` });
      return result;
    });
  });
