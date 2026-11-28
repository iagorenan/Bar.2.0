import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createEntityClient, findUserByEmail, createSession, hashPassword, verifyPassword } from "../src/lib/db.server.js";
import { mockPool, mockGetPool } from "./mock-db.js";

vi.mock("../src/lib/db.server.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getPool: mockGetPool,
  };
});

const email = `test-${Date.now()}@example.com`;
const password = "senha-teste-123456";

beforeAll(() => {
  mockPool.query.mockClear();
  mockPool.query.mockReset();
});

afterAll(() => {
  mockPool.query.mockClear();
});

describe("Auth integration with mocks", () => {
  it("cria usuário e hash password correto", async () => {
    const user = await mockPool.query(
      `INSERT INTO mesa_records (id, entity_type, organization_id, establishment_id, lookup_email, lookup_slug, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), "User", "", "", email, null, new Date().toISOString(), new Date().toISOString(), JSON.stringify({ email, full_name: "Teste", role: "user", password_hash: await hashPassword(password) })]
    );
    expect(user[0].affectedRows).toBe(1);
    const account = await findUserByEmail(email);
    expect(account).toBeTruthy();
    expect(await verifyPassword(password, account.password_hash)).toBe(true);
  });

  it("rejeita senha incorreta", async () => {
    const account = await findUserByEmail(email);
    expect(await verifyPassword("senha-errada", account.password_hash)).toBe(false);
  });

  it("não permite e-mail duplicado via INSERT UNIQUE", async () => {
    // Primeira inserção já feita no teste anterior
    await expect(
      mockPool.query(
        `INSERT INTO mesa_records (id, entity_type, organization_id, establishment_id, lookup_email, lookup_slug, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), "User", "", "", email, null, new Date().toISOString(), new Date().toISOString(), JSON.stringify({ email, full_name: "Duplicado", role: "user", password_hash: await hashPassword("senha") })]
      )
    ).rejects.toThrow(); // Viola UNIQUE KEY uq_user_email
  });
});