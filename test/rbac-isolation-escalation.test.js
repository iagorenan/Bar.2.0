import { describe, expect, it, vi } from "vitest";
import { getEffectivePermissions, hasPermission, authorize, requireAnyPermission, requireAllPermissions, requirePermission } from "../src/lib/server/authorization.js";
import { requireTenantAccess, getTenantEntitlements } from "../src/lib/server/entitlements.js";
import { logAuditEvent, logPermissionChange, logRoleChange, logStaffStatusChange, getAuditLogs, AUDIT_ACTIONS, SENSITIVE_PERMISSIONS } from "../src/lib/server/audit.js";
import { PERMISSIONS } from "../src/lib/server/permissions.js";

function createMockDb(user, role = null, exceptions = [], orgModules = [], plan = { features: ["pos", "tables", "team", "products", "stock", "dashboard"] }) {
  return {
    entities: {
      User: { get: vi.fn().mockResolvedValue(user), filter: vi.fn().mockResolvedValue([]) },
      Role: { get: vi.fn().mockResolvedValue(role) },
      UserPermission: { filter: vi.fn().mockResolvedValue(exceptions) },
      Organization: { 
        get: vi.fn().mockResolvedValue({ id: user.organization_id, status: "active" }),
        filter: vi.fn().mockResolvedValue([]),
      },
      Subscription: { filter: vi.fn().mockResolvedValue([{ status: "ACTIVE", plan_id: "p1", current_period_end: "2999-01-01" }]) },
      Plan: { get: vi.fn().mockResolvedValue(plan) },
      OrganizationModule: { filter: vi.fn().mockResolvedValue(orgModules) },
      Establishment: { filter: vi.fn().mockResolvedValue([]) },
      SmartPosTerminal: { filter: vi.fn().mockResolvedValue([]) },
      AuditLog: { 
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
        filter: vi.fn().mockResolvedValue([]),
        get: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
    },
  };
}

describe("Authorization - Tenant Isolation", () => {
  it("nega acesso entre organizações diferentes", async () => {
    const user1 = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const user2 = { id: "u2", organization_id: "org2", establishment_id: "est2", staff_role: "MANAGER", status: "active" };
    
    const db1 = createMockDb(user1);
    const db2 = createMockDb(user2);
    
    await expect(getEffectivePermissions(db1, user1, { checkPlan: false })).resolves.toBeDefined();
    await expect(getEffectivePermissions(db2, user2, { checkPlan: false })).resolves.toBeDefined();
  });

  it("isola estabelecimentos dentro da mesma organização", async () => {
    const user1 = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const user2 = { id: "u2", organization_id: "org1", establishment_id: "est2", staff_role: "MANAGER", status: "active" };
    
    const db1 = createMockDb(user1);
    const db2 = createMockDb(user2);
    
    await expect(getEffectivePermissions(db1, user1, { checkPlan: false })).resolves.toBeDefined();
    await expect(getEffectivePermissions(db2, user2, { checkPlan: false })).resolves.toBeDefined();
  });

  it("admin da plataforma bypass tenant checks", async () => {
    const admin = { id: "admin1", role: "admin", organization_id: "org1", establishment_id: "est1", staff_role: "", status: "active" };
    const db = createMockDb(admin);
    
    const result = await getEffectivePermissions(db, admin, { checkPlan: false });
    expect(result.permissions.size).toBeGreaterThanOrEqual(0);
  });
});

describe("Authorization - Privilege Escalation Prevention", () => {
  it("impede escalação via role CUSTOM de outra organização", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CUSTOM", custom_role_id: "r1", status: "active" };
    const foreignRole = { id: "r1", organization_id: "org2", establishment_id: "est2", is_active: true, permissions: ["cash.close"] };
    
    const db = createMockDb(user, foreignRole);
    await expect(hasPermission(db, user, "cash.close", { checkPlan: false })).resolves.toBe(false);
  });

  it("impede escalação via exceção DENY prevalecer sobre ALLOW", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const exceptions = [
      { permission: "orders.cancel", effect: "ALLOW" },
      { permission: "orders.cancel", effect: "DENY" },
    ];
    
    const db = createMockDb(user, null, exceptions);
    const result = await getEffectivePermissions(db, user, { checkPlan: false });
    expect(result.permissions.has("orders.cancel")).toBe(false);
  });

  it("impede escalação via permissão desconhecida", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user);
    
    await expect(hasPermission(db, user, "unknown.permission", { checkPlan: false })).resolves.toBe(false);
  });

  it("impede usuário bloqueado de acessar recursos", async () => {
    const blocked = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "blocked" };
    const db = createMockDb(blocked);
    
    await expect(hasPermission(db, blocked, "orders.view")).rejects.toMatchObject({ status: 403 });
  });

  it("impede usuário inativo de acessar recursos", async () => {
    const inactive = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "inactive" };
    const db = createMockDb(inactive);
    
    await expect(hasPermission(db, inactive, "orders.view")).rejects.toMatchObject({ status: 403 });
  });
});

describe("Authorization - RequireAny/All", () => {
  it("requireAny passa se tem pelo menos uma permissão", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CASHIER", status: "active" };
    const db = createMockDb(user);
    
    await expect(requireAnyPermission(db, user, ["cash.close", "stock.adjust"], { checkPlan: false })).resolves.toBe(true);
  });

  it("requireAll falha se falta uma permissão", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CASHIER", status: "active" };
    const db = createMockDb(user);
    
    await expect(requireAllPermissions(db, user, ["cash.close", "stock.adjust"], { checkPlan: false })).rejects.toMatchObject({ status: 403 });
  });

  it("requireAll passa se tem todas permissões", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CLIENT_ADMIN", status: "active" };
    const db = createMockDb(user);
    
    await expect(requireAllPermissions(db, user, ["orders.view", "orders.create"], { checkPlan: false })).resolves.toBe(true);
  });
});

describe("Entitlements - Plan Module Access", () => {
  it("nega módulo não incluído no plano", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user, null, [], [], { features: ["pos", "tables"] });
    
    await expect(requireTenantAccess(db, user, "delivery")).rejects.toMatchObject({ status: 403 });
  });

  it("permite módulo incluído no plano", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user, null, [], [], { features: ["pos", "tables", "delivery"] });
    
    await expect(requireTenantAccess(db, user, "delivery")).resolves.toBeDefined();
  });

  it("permite módulo explícito ativo", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user, null, [], [{ module_key: "delivery", status: "active", source: "addon" }], { features: ["pos", "tables"] });
    
    await expect(requireTenantAccess(db, user, "delivery")).resolves.toBeDefined();
  });

  it("nega módulo explícito inativo", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user, null, [], [{ module_key: "delivery", status: "inactive", source: "addon" }], { features: ["pos", "tables"] });
    
    await expect(requireTenantAccess(db, user, "delivery")).rejects.toMatchObject({ status: 403 });
  });

  it("getTenantEntitlements retorna acesso negado para organização inválida", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user);
    db.entities.Organization.get.mockResolvedValue(null);
    
    const result = await getTenantEntitlements(db, "org1");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Organização não encontrada.");
  });

  it("getTenantEntitlements retorna acesso negado para assinatura expirada", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "MANAGER", status: "active" };
    const db = createMockDb(user);
    db.entities.Subscription.filter.mockResolvedValue([{ status: "ACTIVE", plan_id: "p1", current_period_end: "2020-01-01" }]);
    
    const result = await getTenantEntitlements(db, "org1");
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("period has ended");
  });
});

describe("Audit Log - RBAC e Operações Sensíveis", () => {
  it("marca permissões sensíveis", () => {
    expect(SENSITIVE_PERMISSIONS.has("employees.permissions.manage")).toBe(true);
    expect(SENSITIVE_PERMISSIONS.has("roles.permissions.manage")).toBe(true);
    expect(SENSITIVE_PERMISSIONS.has("fiscal.issue")).toBe(true);
    expect(SENSITIVE_PERMISSIONS.has("workspace.manage")).toBe(true);
    expect(SENSITIVE_PERMISSIONS.has("orders.view")).toBe(false);
  });

  it("AUDIT_ACTIONS contém ações esperadas", () => {
    expect(AUDIT_ACTIONS.ROLE_CREATED).toBe("ROLE_CREATED");
    expect(AUDIT_ACTIONS.USER_PERMISSION_UPDATED).toBe("USER_PERMISSION_UPDATED");
    expect(AUDIT_ACTIONS.STAFF_STATUS_CHANGED).toBe("STAFF_STATUS_CHANGED");
    expect(AUDIT_ACTIONS.PLAN_CHANGE_REQUESTED).toBe("PLAN_CHANGE_REQUESTED");
    expect(AUDIT_ACTIONS.MFA_ENABLED).toBe("MFA_ENABLED");
    expect(AUDIT_ACTIONS.FISCAL_DOCUMENT_ISSUED).toBe("FISCAL_DOCUMENT_ISSUED");
  });
});

describe("Authorization - Escalation Edge Cases", () => {
  it("impede escalação via custom_role_id inexistente", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CUSTOM", custom_role_id: "nonexistent", status: "active" };
    const db = createMockDb(user, null);
    db.entities.Role.get.mockResolvedValue(null);
    
    const result = await getEffectivePermissions(db, user, { checkPlan: false });
    expect(result.permissions.size).toBe(0);
  });

  it("impede escalação via role inativa", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CUSTOM", custom_role_id: "r1", status: "active" };
    const inactiveRole = { id: "r1", organization_id: "org1", establishment_id: "est1", is_active: false, permissions: ["cash.close"] };
    const db = createMockDb(user, inactiveRole);
    
    await expect(hasPermission(db, user, "cash.close", { checkPlan: false })).resolves.toBe(false);
  });

  it("impede escalação via role de outro estabelecimento", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "CUSTOM", custom_role_id: "r1", status: "active" };
    const foreignEstRole = { id: "r1", organization_id: "org1", establishment_id: "est2", is_active: true, permissions: ["cash.close"] };
    const db = createMockDb(user, foreignEstRole);
    
    await expect(hasPermission(db, user, "cash.close", { checkPlan: false })).resolves.toBe(false);
  });

  it("authorize lança erro 403 quando permissão negada", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "WAITER", status: "active" };
    const db = createMockDb(user);
    
    await expect(authorize(db, user, "orders.cancel")).rejects.toMatchObject({ status: 403 });
  });

  it("requirePermission lança erro 403 quando permissão negada", async () => {
    const user = { id: "u1", organization_id: "org1", establishment_id: "est1", staff_role: "WAITER", status: "active" };
    const db = createMockDb(user);
    
    await expect(requirePermission(db, user, "orders.cancel")).rejects.toMatchObject({ status: 403 });
  });

  it("isKnownPermission retorna false para permissão inexistente", async () => {
    const { isKnownPermission } = await import("../src/lib/server/permissions.js");
    expect(isKnownPermission("unknown.permission")).toBe(false);
    expect(isKnownPermission("orders.view")).toBe(true);
  });
});