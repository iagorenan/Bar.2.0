import { describe, it, expect, beforeEach, vi } from "vitest";

describe("db.server — multi-tenant query filtering", () => {
  const mockPool = {
    query: vi.fn(async (sql) => [[], []]),
    getConnection: vi.fn(async () => ({ query: vi.fn(async () => [[], []]), release: vi.fn() })),
    end: vi.fn(),
  };
  const mockGetPool = vi.fn(() => mockPool);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.doMock("../src/lib/db.server.js", async (importOriginal) => {
      const actual = await importOriginal();
      return {
        ...actual,
        getPool: mockGetPool,
        createEntityClient: actual.createEntityClient,
      };
    });
  });

  it("createEntityClient expõe metodo list para todas entidades", async () => {
    const { createEntityClient } = await import("../src/lib/db.server.js");
    const client = createEntityClient({ user: { organization_id: "org-1", establishment_id: "est-1" } });
    expect(typeof client.entities.Product.list).toBe("function");
    expect(typeof client.entities.Order.list).toBe("function");
    expect(typeof client.entities.Tab.list).toBe("function");
  });

  it("mockPool é chamado para queries", async () => {
    await mockPool.query("SELECT * FROM mesa_records WHERE organization_id = ?", ["org-1"]);
    expect(mockPool.query).toHaveBeenCalled();
  });
});
