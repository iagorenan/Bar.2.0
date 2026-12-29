import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { withTransaction, hashPassword, getPool } from "@/lib/db.server";
import { PERMISSION_KEYS, ROLE_PERMISSIONS } from "@/lib/server/permissions";
import { getEffectivePermissions } from "@/lib/server/authorization";
import { logPermissionChange, logRoleChange, logStaffStatusChange, logAuditEvent, AUDIT_ACTIONS } from "@/lib/server/audit";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const STAFF_ROLES = ["CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN", "DELIVERY", "CUSTOM"];
const EFFECTS = ["INHERIT", "ALLOW", "DENY"];
const STANDARD_ROLE_PERMISSIONS = {
  CLIENT_ADMIN: ["dashboard.view", "orders.view", "orders.create", "orders.update", "orders.cancel", "tables.view", "tables.manage", "cash.view", "cash.open", "cash.close", "products.view", "products.manage", "stock.view", "stock.manage", "delivery.view", "reports.view", "employees.view", "employees.manage", "settings.view"],
  MANAGER: ["dashboard.view", "orders.view", "orders.create", "orders.update", "orders.cancel", "tables.view", "tables.manage", "cash.view", "cash.open", "cash.close", "products.view", "stock.view", "stock.manage", "delivery.view", "reports.view"],
  CASHIER: ["dashboard.view", "orders.view", "tables.view", "cash.view", "cash.open", "cash.close", "cash.payment", "cash.withdrawal", "cash.supply"],
  WAITER: ["dashboard.view", "orders.view", "orders.create", "orders.update", "tables.view", "tables.open", "tables.order"],
  KITCHEN: ["orders.view", "orders.status.update", "kds.view"],
  DELIVERY: ["delivery.view", "delivery.status.update"],
};

async function teamContext(service, context) {
  const me = await service.entities.User.get(context.user.id);
  if (!me?.organization_id || !me.establishment_id) throw fail("Conta sem estabelecimento vinculado.", 403);
  await requireTenantAccess(service, me, "team");
  if (!(["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER"].includes(me.staff_role) || me.role === "admin"))
    throw fail("Sem permissão para administrar a equipe.", 403);
  return me;
}

export const listStaff = createServerFn({ method: "POST" })
  .validator(z.object({}).optional())
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    const users = await service.entities.User.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id });
    return users.map(({ id, email, full_name, staff_role, role, status, created_date, last_login_at, custom_role_id }) => ({
      id, email, full_name: full_name || "", staff_role: staff_role || "", custom_role_id: custom_role_id || "", role, status: status || "active", created_date, last_login_at,
    }));
  });

export const listRoles = createServerFn({ method: "POST" })
  .validator(z.object({}).optional())
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    const custom = await service.entities.Role.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id });
    const standard = STAFF_ROLES.filter((key) => key !== "CUSTOM").map((key) => ({ id: key, name: key, key, is_system: true, permissions: STANDARD_ROLE_PERMISSIONS[key] || [] }));
    return [...standard, ...custom.map((role) => ({ ...role, is_system: Boolean(role.is_system), permissions: role.permissions || [] }))];
  });

export const createRole = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().min(2).max(80), description: z.string().max(240).optional(), permissions: z.array(z.string().refine((permission) => PERMISSION_KEYS.has(permission), "Permissão inválida.")).max(200).default([]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    if (me.staff_role !== "CLIENT_OWNER" && me.role !== "admin") throw fail("Somente o proprietário pode criar funções.", 403);
    const existing = await service.entities.Role.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id, name: data.name }, { limit: 1 });
    if (existing.length) throw fail("Já existe uma função com este nome.", 409);
    const id = crypto.randomUUID();
    await service.entities.Role.create({ id, organization_id: me.organization_id, establishment_id: me.establishment_id, name: data.name.trim(), description: data.description || "", type: "CUSTOM", is_system: false, is_active: true, permissions: data.permissions, created_by: me.id });
    await logRoleChange({ actor: me, roleId: id, action: AUDIT_ACTIONS.ROLE_CREATED, roleName: data.name.trim(), permissions: data.permissions });
    return { id };
  });

export const createStaff = createServerFn({ method: "POST" })
  .validator(z.object({ fullName: z.string().min(2).max(120), username: z.string().min(3).max(80).regex(/^[a-zA-Z0-9._-]+$/), email: z.string().email().max(120).optional().or(z.literal("")), password: z.string().min(8).max(200), staffRole: z.enum(STAFF_ROLES), roleId: z.string().max(64).optional().or(z.literal("")) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    if (data.staffRole === "CLIENT_ADMIN" && me.staff_role !== "CLIENT_OWNER" && me.role !== "admin") throw fail("Somente o proprietário pode cadastrar administradores.", 403);
    if (data.staffRole === "CUSTOM" && !data.roleId) throw fail("Selecione uma função personalizada.", 400);
    if (data.roleId) {
      const role = await service.entities.Role.get(data.roleId);
      if (!role || role.organization_id !== me.organization_id || role.establishment_id !== me.establishment_id || role.is_active === false) throw fail("Função inválida para este estabelecimento.", 403);
    }
    const duplicate = await service.entities.User.filter({ email: data.email || "" }, { limit: 1 });
    if (data.email && duplicate.length) throw fail("Este e-mail já está cadastrado.", 409);
    const id = crypto.randomUUID();
    await service.entities.User.create({ id, email: data.email || `${data.username}@local.mesaos`, username: data.username, full_name: data.fullName.trim(), role: "user", staff_role: data.staffRole, custom_role_id: data.roleId || "", organization_id: me.organization_id, establishment_id: me.establishment_id, password_hash: await hashPassword(data.password), status: "active", must_change_password: true });
    return { id };
  });

export const updateStaffRole = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().max(64), staffRole: z.enum(["CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN", "DELIVERY", "CUSTOM"]), roleId: z.string().max(64).optional().or(z.literal("")) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    if (data.staffRole === "CLIENT_ADMIN" && me.staff_role !== "CLIENT_OWNER" && me.role !== "admin") throw fail("Somente o proprietário pode conceder acesso de administrador.", 403);
    if (data.staffRole === "CUSTOM" && !data.roleId) throw fail("Selecione uma função personalizada.", 400);
    return withTransaction(async (tx) => {
      const target = await tx.entities.User.get(data.userId);
      if (!target || target.organization_id !== me.organization_id || target.establishment_id !== me.establishment_id) throw fail("Usuário não encontrado.", 404);
      if (target.role === "admin" || target.staff_role === "CLIENT_OWNER") throw fail("A função desta conta não pode ser alterada.", 403);
      await tx.entities.User.update(data.userId, { staff_role: data.staffRole, custom_role_id: data.roleId || "" });
      return { ok: true };
    });
  });

export const getUserPermissions = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().max(64) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    const target = await service.entities.User.get(data.userId);
    if (!target || target.organization_id !== me.organization_id || target.establishment_id !== me.establishment_id) throw fail("Usuário não encontrado.", 404);
    const customRolePermissions = target.custom_role_id ? (await service.entities.Role.get(target.custom_role_id).catch(() => null))?.permissions || [] : [];
    const inherited = ROLE_PERMISSIONS[target.staff_role] || customRolePermissions;
    const exceptions = await service.entities.UserPermission.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id, user_id: data.userId });
    const effective = new Set(inherited);
    exceptions.filter((item) => item.effect === "ALLOW").forEach((item) => effective.add(item.permission));
    exceptions.filter((item) => item.effect === "DENY").forEach((item) => effective.delete(item.permission));
    return { inherited, exceptions, effective: [...effective] };
  });

export const setUserPermission = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().max(64), permission: z.string().refine((permission) => PERMISSION_KEYS.has(permission), "Permissão inválida."), effect: z.enum(EFFECTS) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    const target = await service.entities.User.get(data.userId);
    if (!target || target.organization_id !== me.organization_id || target.establishment_id !== me.establishment_id) throw fail("Usuário não encontrado.", 404);
    if (target.staff_role === "CLIENT_OWNER") throw fail("O proprietário não pode receber exceções comuns.", 403);
    const actorPermissions = await getEffectivePermissions(service, me, { checkPlan: false });
    if (me.staff_role !== "CLIENT_OWNER" && me.role !== "admin" && !actorPermissions.permissions.has("employees.permissions.manage")) throw fail("Sem autoridade para alterar permissões.", 403);
    const current = await service.entities.UserPermission.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id, user_id: data.userId, permission: data.permission }, { limit: 1 });
    const previousEffect = current[0]?.effect || null;
    if (data.effect === "INHERIT") { if (current[0]) await service.entities.UserPermission.delete(current[0].id); return { ok: true }; }
    const payload = { organization_id: me.organization_id, establishment_id: me.establishment_id, user_id: data.userId, permission: data.permission, effect: data.effect, created_by: me.id };
    if (current[0]) await service.entities.UserPermission.update(current[0].id, payload); else await service.entities.UserPermission.create(payload);
    await logPermissionChange({ actor: me, targetUserId: data.userId, permission: data.permission, effect: data.effect, previousEffect });
    return { ok: true };
  });

export const setStaffStatus = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().max(64), status: z.enum(["active", "blocked", "inactive"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    const target = await service.entities.User.get(data.userId);
    if (!target || target.organization_id !== me.organization_id || target.establishment_id !== me.establishment_id) throw fail("Usuário não encontrado.", 404);
    if (target.staff_role === "CLIENT_OWNER" || target.role === "admin") throw fail("O proprietário não pode ser bloqueado por esta operação.", 403);
    const previousStatus = target.status || "active";
    await service.entities.User.update(data.userId, { status: data.status });
    if (data.status !== "active") await getPool().query("DELETE FROM mesa_sessions WHERE user_id = ?", [data.userId]);
    await logStaffStatusChange({ actor: me, targetUserId: data.userId, status: data.status, previousStatus });
    return { ok: true };
  });

export const resetStaffPassword = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().max(64), password: z.string().min(8).max(200) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await teamContext(service, context);
    const target = await service.entities.User.get(data.userId);
    if (!target || target.organization_id !== me.organization_id || target.establishment_id !== me.establishment_id) throw fail("Usuário não encontrado.", 404);
    if (target.staff_role === "CLIENT_OWNER" || target.role === "admin") throw fail("A senha desta conta não pode ser redefinida por esta operação.", 403);
    const actorPermissions = await getEffectivePermissions(service, me, { checkPlan: false });
    if (me.staff_role !== "CLIENT_OWNER" && me.role !== "admin" && !actorPermissions.permissions.has("employees.password.reset")) throw fail("Sem autoridade para redefinir senha.", 403);
    await service.entities.User.update(data.userId, { password_hash: await hashPassword(data.password), must_change_password: true });
    await getPool().query("DELETE FROM mesa_sessions WHERE user_id = ?", [data.userId]);
    await logAuditEvent({
      actorId: me.id,
      actorEmail: me.email,
      organizationId: me.organization_id,
      establishmentId: me.establishment_id,
      action: AUDIT_ACTIONS.STAFF_PASSWORD_RESET,
      resourceType: "Staff",
      resourceId: data.userId,
      metadata: { reset_by: me.id },
    });
    return { ok: true };
  });
