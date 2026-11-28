import { vi } from "vitest";

export const mockPool = {
  query: vi.fn(async (sql) => {
    // Simula comportamento esperado por create/findUserByEmail
    if (String(sql).includes("INSERT INTO mesa_records")) {
      return [{ insertId: undefined, affectedRows: 1 }];
    }
    if (String(sql).includes("SELECT id FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ?")) {
      return [[], []];
    }
    if (String(sql).includes("SELECT id, data FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ?")) {
      return [[], []];
    }
    return [[], []];
  }),
  getConnection: vi.fn(async () => ({
    query: vi.fn(async (sql) => [[], []]),
    release: vi.fn(),
    commit: vi.fn(async () => {}),
    rollback: vi.fn(async () => {}),
  })),
  end: vi.fn(async () => {}),
};

export const mockGetPool = vi.fn(() => mockPool);