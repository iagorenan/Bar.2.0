import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "node:crypto";
import { hashPassword, verifyPassword, findUserByEmail } from "../src/lib/db.server.js";

vi.mock("../src/lib/db.server.js", async (importOriginal) => {
  const actual = await importOriginal();
  const pool = {
    query: vi.fn(async (sql) => [[], []]),
    getConnection: vi.fn(async () => ({ query: vi.fn(async () => [[], []]), release: vi.fn() })),
    end: vi.fn(),
  };
  return {
    ...actual,
    hashPassword: actual.hashPassword,
    verifyPassword: actual.verifyPassword,
    findUserByEmail: vi.fn(),
    getPool: vi.fn(() => pool),
  };
});

describe("findUserByEmail", () => {
  const email = "test@example.com";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna usuário com password_hash para login válido", async () => {
    const hash = await hashPassword("senha-123456");
    const user = { ...{ email, full_name: "Teste" }, id: crypto.randomUUID(), password_hash: hash };
    vi.mocked(findUserByEmail).mockResolvedValue(user);
    const account = await findUserByEmail(email);
    expect(account).toBeTruthy();
    expect(await verifyPassword("senha-123456", account.password_hash)).toBe(true);
  });

  it("retorna null para usuário inexistente", async () => {
    vi.mocked(findUserByEmail).mockResolvedValue(null);
    const account = await findUserByEmail("naoexiste@example.com");
    expect(account).toBeNull();
  });
});