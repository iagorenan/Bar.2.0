import { describe, it, expect, vi } from "vitest";
import { requireTenantAccess } from "../src/lib/server/entitlements.js";

function dbFor(organization, subscriptions, plan, modules = []) {
  return {
    entities: {
      Organization: { get: vi.fn().mockResolvedValue(organization) },
      Subscription: { filter: vi.fn().mockResolvedValue(subscriptions) },
      Plan: { get: vi.fn().mockResolvedValue(plan) },
      OrganizationModule: { filter: vi.fn().mockResolvedValue(modules) },
    },
  };
}

describe("Multi-tenant isolation (basic)", () => {
  it("bloqueia organização inexistente com 403", async () => {
    const db = dbFor(null, [], null);
    const err = await requireTenantAccess(db, { role: "CLIENT_OWNER", organization_id: "org-inexistente" }, "dashboard").catch((e) => e);
    expect(err).toMatchObject({ status: 403 });
  });

  it("bloqueia conta sem organização vinculada com 403", async () => {
    const db = dbFor(null, [], null);
    const err = await requireTenantAccess(db, { role: "CLIENT_OWNER" }, "dashboard").catch((e) => e);
    expect(err).toMatchObject({ status: 403 });
  });

  it("bloqueia organização suspensa com 403", async () => {
    const db = dbFor({ id: "org-1", status: "suspended" }, [{ status: "ACTIVE", plan_id: "p1", current_period_end: "2999-01-01" }], { features: ["pos"] });
    const err = await requireTenantAccess(db, { role: "CLIENT_OWNER", organization_id: "org-1" }, "dashboard").catch((e) => e);
    expect(err).toMatchObject({ status: 403 });
  });

  it("bloqueia módulo não liberado no plano com 403", async () => {
    const db = dbFor({ id: "org-1", status: "active" }, [{ status: "ACTIVE", plan_id: "p1", current_period_end: "2999-01-01" }], { features: ["pos"] });
    const err = await requireTenantAccess(db, { role: "CLIENT_OWNER", organization_id: "org-1" }, "dashboard").catch((e) => e);
    expect(err).toMatchObject({ status: 403 });
  });

  it("aceita módulo ativo no plano", async () => {
    const db = dbFor({ id: "org-1", status: "active" }, [{ status: "ACTIVE", plan_id: "p1", current_period_end: "2999-01-01" }], { features: ["pos", "dashboard"] });
    const res = await requireTenantAccess(db, { role: "CLIENT_OWNER", organization_id: "org-1" }, "dashboard");
    expect(res.organization).toMatchObject({ id: "org-1" });
    expect(res.module).toMatchObject({ module_key: "dashboard" });
  });

  it("libera plataforma para admin sem organização", async () => {
    const db = dbFor(null, [], null);
    const res = await requireTenantAccess(db, { role: "admin" }, "dashboard");
    expect(res.modules.size).toBe(0);
  });

  it("bloqueia assinatura expirada com 403", async () => {
    const db = dbFor({ id: "org-1", status: "active" }, [{ status: "ACTIVE", plan_id: "p1", current_period_end: "2020-01-01" }], { features: ["pos", "dashboard"] });
    const err = await requireTenantAccess(db, { role: "CLIENT_OWNER", organization_id: "org-1" }, "dashboard").catch((e) => e);
    expect(err).toMatchObject({ status: 403 });
  });
});
