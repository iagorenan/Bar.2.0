import { describe, expect, it } from "vitest";
import { getEffectivePermissions, hasPermission, requireAnyPermission, requireAllPermissions } from "../src/lib/server/authorization.js";
import { isSessionUserActive } from "../src/lib/db.server.js";

function dbFor(user, role = null, exceptions = []) {
  return {
    entities: {
      User: { get: async () => user },
      Role: { get: async () => role },
      UserPermission: { filter: async () => exceptions },
      Organization: { get: async () => ({ id: user.organization_id, status: "active" }) },
      Subscription: { filter: async () => [{ status: "ACTIVE", plan_id: "p1", current_period_end: "2999-01-01" }] },
      Plan: { get: async () => ({ features: ["pos", "tables", "team", "products", "stock", "dashboard"] }) },
      OrganizationModule: { filter: async () => [] },
    },
  };
}

describe("sessões", () => {
  it("rejeita usuário desativado ou bloqueado", () => {
    expect(isSessionUserActive({ status: "inactive" })).toBe(false);
    expect(isSessionUserActive({ status: "blocked" })).toBe(false);
    expect(isSessionUserActive({ status: "active" })).toBe(true);
  });
});

describe("authorization centralizado", () => {
  it("resolve permissões herdadas da função padrão", async () => {
    const user = { id: "u1", organization_id: "o1", establishment_id: "e1", staff_role: "WAITER", status: "active" };
    expect(await hasPermission(dbFor(user), user, "orders.create", { checkPlan: false })).toBe(true);
    expect(await hasPermission(dbFor(user), user, "cash.close", { checkPlan: false })).toBe(false);
  });

  it("não entrega permissões globais SaaS ao dono de estabelecimento", async () => {
    const user = { id: "u1", organization_id: "o1", establishment_id: "e1", staff_role: "CLIENT_OWNER", status: "active" };
    const result = await getEffectivePermissions(dbFor(user), user, { checkPlan: false });
    expect(result.permissions.has("settings.integrations.update")).toBe(true);
    expect(result.permissions.has("saas.finance.manage")).toBe(false);
    expect(result.permissions.has("saas.payouts.manage")).toBe(false);
  });

  it("aplica ALLOW e DENY individual com DENY prevalecendo", async () => {
    const user = { id: "u1", organization_id: "o1", establishment_id: "e1", staff_role: "WAITER", status: "active" };
    const db = dbFor(user, null, [
      { permission: "cash.view", effect: "ALLOW" },
      { permission: "orders.create", effect: "DENY" },
    ]);
    const result = await getEffectivePermissions(db, user, { checkPlan: false });
    expect(result.permissions.has("cash.view")).toBe(true);
    expect(result.permissions.has("orders.create")).toBe(false);
  });

  it("resolve função personalizada somente no estabelecimento correto", async () => {
    const user = { id: "u1", organization_id: "o1", establishment_id: "e1", staff_role: "CUSTOM", custom_role_id: "r1", status: "active" };
    const role = { id: "r1", organization_id: "o1", establishment_id: "e1", is_active: true, permissions: ["stock.view"] };
    expect(await hasPermission(dbFor(user, role), user, "stock.view", { checkPlan: false })).toBe(true);
    const foreignRole = { ...role, establishment_id: "e2", permissions: ["cash.close"] };
    expect(await hasPermission(dbFor(user, foreignRole), user, "cash.close", { checkPlan: false })).toBe(false);
  });

  it("nega usuário bloqueado e permissão desconhecida", async () => {
    const blocked = { id: "u1", organization_id: "o1", establishment_id: "e1", staff_role: "MANAGER", status: "blocked" };
    await expect(hasPermission(dbFor(blocked), blocked, "orders.view")).rejects.toMatchObject({ status: 403 });
    expect(await hasPermission(dbFor({ ...blocked, status: "active" }), { ...blocked, status: "active" }, "not.real", { checkPlan: false })).toBe(false);
  });

  it("valida requireAny e requireAll", async () => {
    const user = { id: "u1", organization_id: "o1", establishment_id: "e1", staff_role: "CASHIER", status: "active" };
    const db = dbFor(user);
    await expect(requireAnyPermission(db, user, ["cash.close", "stock.adjust"], { checkPlan: false })).resolves.toBe(true);
    await expect(requireAllPermissions(db, user, ["cash.close", "stock.adjust"], { checkPlan: false })).rejects.toMatchObject({ status: 403 });
  });
});
