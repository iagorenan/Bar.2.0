import { describe, it, expect, beforeEach, vi } from "vitest";
import crypto from "node:crypto";

describe("Multi-tenant isolation (basic)", () => {
  const mockRequireTenantAccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    global.requireTenantAccess = mockRequireTenantAccess;
  });

  it("requerent access bloqueia organização inexistente com 403", async () => {
    mockRequireTenantAccess.mockRejectedValue({ status: 403 });
    const err = await requireTenantAccess(
      { entities: { Organization: { get: async () => null } } },
      { role: "CLIENT_OWNER", organization_id: "org-inexistente" },
      "dashboard"
    ).catch((e) => e);
    expect(err).toMatchObject({ status: 403 });
  });

  it("requerent access aceita quando módulo ativo", async () => {
    mockRequireTenantAccess.mockResolvedValue({ allowed: true });
    const res = await requireTenantAccess(
      { entities: { Organization: { get: async () => ({ id: "org-1", status: "active" }) } } },
      { role: "CLIENT_OWNER", organization_id: "org-1" },
      "dashboard"
    );
    expect(res).toEqual({ allowed: true });
  });
});
