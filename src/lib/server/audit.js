import { createEntityClient } from "@/lib/db.server";
import { PERMISSIONS } from "@/lib/server/permissions";

const client = () => createEntityClient({ serviceRole: true });

export const AUDIT_ACTIONS = Object.freeze({
  ROLE_CREATED: "ROLE_CREATED",
  ROLE_UPDATED: "ROLE_UPDATED",
  ROLE_DELETED: "ROLE_DELETED",
  USER_PERMISSION_UPDATED: "USER_PERMISSION_UPDATED",
  STAFF_STATUS_CHANGED: "STAFF_STATUS_CHANGED",
  STAFF_PASSWORD_RESET: "STAFF_PASSWORD_RESET",
  STAFF_CREATED: "STAFF_CREATED",
  STAFF_UPDATED: "STAFF_UPDATED",
  PLAN_CHANGE_REQUESTED: "PLAN_CHANGE_REQUESTED",
  PLAN_CHANGE_COMPLETED: "PLAN_CHANGE_COMPLETED",
  ORGANIZATION_PROVISIONED: "ORGANIZATION_PROVISIONED",
  SETTINGS_UPDATED: "SETTINGS_UPDATED",
  SETTINGS_STORE_UPDATED: "SETTINGS_STORE_UPDATED",
  SETTINGS_PAYMENT_UPDATED: "SETTINGS_PAYMENT_UPDATED",
  SETTINGS_PRINTERS_UPDATED: "SETTINGS_PRINTERS_UPDATED",
  SETTINGS_INTEGRATIONS_UPDATED: "SETTINGS_INTEGRATIONS_UPDATED",
  SETTINGS_NOTIFICATIONS_UPDATED: "SETTINGS_NOTIFICATIONS_UPDATED",
  MFA_ENABLED: "MFA_ENABLED",
  MFA_DISABLED: "MFA_DISABLED",
  MFA_BACKUP_CODES_GENERATED: "MFA_BACKUP_CODES_GENERATED",
  PASSWORD_CHANGED: "PASSWORD_CHANGED",
  FISCAL_DOCUMENT_ISSUED: "FISCAL_DOCUMENT_ISSUED",
  FISCAL_DOCUMENT_CANCELLED: "FISCAL_DOCUMENT_CANCELLED",
  ADDON_PURCHASED: "ADDON_PURCHASED",
  ADDON_CANCELLED: "ADDON_CANCELLED",
});

export const SENSITIVE_PERMISSIONS = new Set([
  PERMISSIONS.EMPLOYEES_PERMISSIONS_MANAGE,
  PERMISSIONS.EMPLOYEES_PASSWORD_RESET,
  PERMISSIONS.ROLES_PERMISSIONS_MANAGE,
  PERMISSIONS.ROLES_CREATE,
  PERMISSIONS.ROLES_UPDATE,
  PERMISSIONS.ROLES_DELETE,
  PERMISSIONS.WORKSPACE_MANAGE,
  PERMISSIONS.SETTINGS_UPDATE,
  PERMISSIONS.SETTINGS_STORE_UPDATE,
  PERMISSIONS.SETTINGS_PAYMENT_UPDATE,
  PERMISSIONS.SETTINGS_INTEGRATIONS_UPDATE,
  PERMISSIONS.FISCAL_ISSUE,
  PERMISSIONS.SAAS_FINANCE_MANAGE,
  PERMISSIONS.SAAS_COMMISSIONS_MANAGE,
  PERMISSIONS.SAAS_PAYOUTS_MANAGE,
  PERMISSIONS.SAAS_EFI_MANAGE,
]);

export async function logAuditEvent({
  actorId,
  actorEmail,
  organizationId,
  establishmentId,
  action,
  resourceType,
  resourceId,
  metadata = {},
  ipAddress = "",
  userAgent = "",
}) {
  const db = client();
  const id = crypto.randomUUID();
  const now = new Date().toISOString().slice(0, 23).replace("T", " ");
  await db.entities.AuditLog.create({
    id,
    organization_id: organizationId || "",
    establishment_id: establishmentId || "",
    actor_id: actorId,
    actor_email: actorEmail,
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    metadata: JSON.stringify(metadata),
    ip_address: ipAddress,
    user_agent: userAgent,
    created_at: now,
  });
  return id;
}

export async function logPermissionChange({
  actor,
  targetUserId,
  permission,
  effect,
  previousEffect = null,
}) {
  return logAuditEvent({
    actorId: actor.id,
    actorEmail: actor.email,
    organizationId: actor.organization_id,
    establishmentId: actor.establishment_id,
    action: AUDIT_ACTIONS.USER_PERMISSION_UPDATED,
    resourceType: "UserPermission",
    resourceId: targetUserId,
    metadata: {
      target_user_id: targetUserId,
      permission,
      effect,
      previous_effect: previousEffect,
    },
  });
}

export async function logRoleChange({
  actor,
  roleId,
  action,
  roleName,
  permissions = [],
  previousPermissions = [],
}) {
  return logAuditEvent({
    actorId: actor.id,
    actorEmail: actor.email,
    organizationId: actor.organization_id,
    establishmentId: actor.establishment_id,
    action,
    resourceType: "Role",
    resourceId: roleId,
    metadata: {
      role_name: roleName,
      permissions,
      previous_permissions: previousPermissions,
    },
  });
}

export async function logStaffStatusChange({
  actor,
  targetUserId,
  status,
  previousStatus,
}) {
  return logAuditEvent({
    actorId: actor.id,
    actorEmail: actor.email,
    organizationId: actor.organization_id,
    establishmentId: actor.establishment_id,
    action: AUDIT_ACTIONS.STAFF_STATUS_CHANGED,
    resourceType: "Staff",
    resourceId: targetUserId,
    metadata: {
      target_user_id: targetUserId,
      status,
      previous_status: previousStatus,
    },
  });
}

export async function logPlanChange({
  actor,
  subscriptionId,
  fromPlan,
  toPlan,
  billingCycle,
}) {
  return logAuditEvent({
    actorId: actor.id,
    actorEmail: actor.email,
    organizationId: actor.organization_id,
    establishmentId: actor.establishment_id,
    action: AUDIT_ACTIONS.PLAN_CHANGE_REQUESTED,
    resourceType: "Subscription",
    resourceId: subscriptionId,
    metadata: {
      from_plan: fromPlan,
      to_plan: toPlan,
      billing_cycle: billingCycle,
    },
  });
}

export async function logMfaChange({
  actor,
  action,
  enabled,
}) {
  return logAuditEvent({
    actorId: actor.id,
    actorEmail: actor.email,
    organizationId: actor.organization_id,
    establishmentId: actor.establishment_id,
    action,
    resourceType: "UserMfa",
    resourceId: actor.id,
    metadata: {
      enabled,
    },
  });
}

export async function logSensitiveOperation({
  actor,
  action,
  resourceType,
  resourceId,
  metadata = {},
  ipAddress = "",
  userAgent = "",
}) {
  return logAuditEvent({
    actorId: actor.id,
    actorEmail: actor.email,
    organizationId: actor.organization_id,
    establishmentId: actor.establishment_id,
    action,
    resourceType,
    resourceId,
    metadata,
    ipAddress,
    userAgent,
  });
}

export async function getAuditLogs({ organizationId, establishmentId, limit = 100, offset = 0, action = null, actorId = null, startDate = null, endDate = null }) {
  const db = client();
  const query = { organization_id: organizationId };
  if (establishmentId) query.establishment_id = establishmentId;
  if (action) query.action = action;
  if (actorId) query.actor_id = actorId;
  if (startDate) query.created_date = { $gte: startDate };
  if (endDate) query.created_date = { ...query.created_date, $lte: endDate };
  return db.entities.AuditLog.filter(query, { sort: "-created_date", limit, skip: offset });
}

export async function getAuditLogById(id) {
  const db = client();
  return db.entities.AuditLog.get(id);
}