import { fail } from "./fail.js";
import { getTenantEntitlements } from "./entitlements.js";
import { PERMISSION_KEYS, ROLE_PERMISSIONS, isKnownPermission } from "./permissions.js";

const activeStatuses = new Set(["active", "ACTIVE"]);
const moduleByPermission = new Map([
  ["cash.", "pos"], ["orders.", "pos"], ["tables.", "tables"], ["tabs.", "tables"],
  ["products.", "pos"], ["categories.", "pos"], ["modifiers.", "pos"], ["menu.", "qrmenu"], ["fiscal.", "fiscal"],
  ["stock.", "stock"], ["delivery.", "delivery"], ["finance.", "finance"], ["reports.", "reports"],
  ["employees.", "team"], ["roles.", "team"], ["audit.", "audit"], ["fiscal.", "fiscal"],
  ["workspace.", "workspace"], ["customers.", "crm"], ["suppliers.", "stock"],
]);

const moduleFor = (permission) => {
  for (const [prefix, module] of moduleByPermission) if (permission.startsWith(prefix)) return module;
  return permission.startsWith("dashboard.") ? "dashboard" : "";
};

const tenantError = (message = "Acesso negado.") => fail(message, 403);

async function loadUser(db, userOrId) {
  const user = typeof userOrId === "string" ? await db.entities.User.get(userOrId).catch(() => null) : userOrId;
  if (!user) throw tenantError("Usuário não encontrado.");
  if (!activeStatuses.has(user.status || "active")) throw tenantError("Usuário inativo.");
  if (!user.organization_id || !user.establishment_id) throw tenantError("Usuário sem estabelecimento autorizado.");
  return user;
}

async function loadCustomPermissions(db, user) {
  if (!user.custom_role_id) return [];
  const role = await db.entities.Role.get(user.custom_role_id).catch(() => null);
  if (!role || role.organization_id !== user.organization_id || role.establishment_id !== user.establishment_id || role.is_active === false) return [];
  return Array.isArray(role.permissions) ? role.permissions.filter(isKnownPermission) : [];
}

export async function getEffectivePermissions(db, userOrId, { checkPlan = true } = {}) {
  const user = await loadUser(db, userOrId);
  const inherited = new Set(ROLE_PERMISSIONS[user.staff_role] || await loadCustomPermissions(db, user));
  const exceptions = await db.entities.UserPermission.filter({ organization_id: user.organization_id, establishment_id: user.establishment_id, user_id: user.id });
  const denied = new Set(exceptions.filter((item) => item.effect === "DENY").map((item) => item.permission));
  const allowed = exceptions.filter((item) => item.effect === "ALLOW").map((item) => item.permission);
  allowed.forEach((permission) => { if (isKnownPermission(permission)) inherited.add(permission); });
  denied.forEach((permission) => inherited.delete(permission));
  if (!checkPlan) return { user, permissions: inherited, exceptions };
  const planRestricted = new Set();
  for (const permission of inherited) {
    const module = moduleFor(permission);
    if (!module) continue;
    const entitlements = await getTenantEntitlements(db, user.organization_id);
    const explicit = entitlements.modules.get(module);
    const includedInPlan = Array.isArray(entitlements.plan?.features) && entitlements.plan.features.includes(module);
    const enabled = explicit ? explicit.status === "active" : includedInPlan;
    if (!entitlements.allowed || !enabled) planRestricted.add(permission);
  }
  planRestricted.forEach((permission) => inherited.delete(permission));
  return { user, permissions: inherited, exceptions };
}

export async function hasPermission(db, userOrId, permission, options) {
  if (!isKnownPermission(permission)) return false;
  const { permissions } = await getEffectivePermissions(db, userOrId, options);
  return permissions.has(permission);
}

export async function authorize(db, userOrId, permission, options) {
  if (!isKnownPermission(permission)) throw tenantError("Permissão desconhecida.");
  const allowed = await hasPermission(db, userOrId, permission, options);
  if (!allowed) throw tenantError("Você não possui permissão para realizar esta operação.");
  return true;
}

export async function requirePermission(db, userOrId, permission, options) {
  return authorize(db, userOrId, permission, options);
}

export async function requireAnyPermission(db, userOrId, permissions, options) {
  if (!Array.isArray(permissions) || permissions.length === 0) throw tenantError("Nenhuma permissão foi informada.");
  const { permissions: effective } = await getEffectivePermissions(db, userOrId, options);
  if (!permissions.some((permission) => isKnownPermission(permission) && effective.has(permission))) throw tenantError("Você não possui permissão para realizar esta operação.");
  return true;
}

export async function requireAllPermissions(db, userOrId, permissions, options) {
  if (!Array.isArray(permissions) || permissions.length === 0) throw tenantError("Nenhuma permissão foi informada.");
  const { permissions: effective } = await getEffectivePermissions(db, userOrId, options);
  if (!permissions.every((permission) => isKnownPermission(permission) && effective.has(permission))) throw tenantError("Você não possui todas as permissões necessárias.");
  return true;
}

export { PERMISSION_KEYS };
