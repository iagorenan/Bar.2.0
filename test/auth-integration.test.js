import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createEntityClient, findUserByEmail, createSession, hashPassword, verifyPassword, getPool } from "../src/lib/db.server.js";

const client = () => createEntityClient();

describe("Auth integration", () => {
  const email = `test-${Date.now()}@example.com`;
  const password = "senha-teste-123456";

  beforeAll(async () => {
    await getPool().query("DELETE FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ?", [email]);
  });

  afterAll(async () => {
    await getPool().query("DELETE FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ?", [email]);
  });

  it("cria usuário e faz login com sucesso", async () => {
    const user = await client().entities.User.create({
      email,
      full_name: "Teste Integração",
      role: "user",
      staff_role: "",
      organization_id: "",
      establishment_id: "",
      password_hash: await hashPassword(password),
    });
    expect(user.email).toBe(email);
    const account = await findUserByEmail(email);
    expect(account).toBeTruthy();
    expect(await verifyPassword(password, account.password_hash)).toBe(true);
    const session = await createSession(account.id);
    expect(session.token).toBeTruthy();
    expect(session.expires).toBeInstanceOf(Date);
  });

  it("rejeita senha incorreta no login", async () => {
    const account = await findUserByEmail(email);
    expect(await verifyPassword("senha-errada", account.password_hash)).toBe(false);
  });

  it("não permite e-mail duplicado", async () => {
    await expect(client().entities.User.create({
      email,
      full_name: "Duplicado",
      role: "user",
      staff_role: "",
      organization_id: "",
      establishment_id: "",
      password_hash: await hashPassword("outra-senha-123"),
    })).rejects.toThrow();
  });
});