import { describe, it, expect, beforeAll } from "vitest";
import { hashPassword, isSessionUserActive, verifyPassword } from "../src/lib/db.server.js";

describe("hashPassword / verifyPassword", () => {
  let stored;

  beforeAll(async () => {
    stored = await hashPassword("senha-super-segura-123");
  });

  it("accepts only active accounts for existing sessions", () => {
    expect(isSessionUserActive({ status: "active" })).toBe(true);
    expect(isSessionUserActive({ status: "ACTIVE" })).toBe(true);
    expect(isSessionUserActive({ status: "inactive" })).toBe(false);
    expect(isSessionUserActive({ status: "blocked" })).toBe(false);
  });

  it("gera salt:hash no formato correto", () => {
    expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
  });

  it("verifica senha correta com sucesso", async () => {
    const ok = await verifyPassword("senha-super-segura-123", stored);
    expect(ok).toBe(true);
  });

  it("rejeita senha incorreta", async () => {
    const ok = await verifyPassword("senha-errada", stored);
    expect(ok).toBe(false);
  });

  it("rejeita hash malformado", async () => {
    expect(await verifyPassword("qualquer", "sem-dois-pontos")).toBe(false);
    expect(await verifyPassword("qualquer", "")).toBe(false);
    expect(await verifyPassword("qualquer", null)).toBe(false);
  });

  it("hashes diferentes para mesma senha (salt aleatório)", async () => {
    const a = await hashPassword("mesma-senha");
    const b = await hashPassword("mesma-senha");
    expect(a).not.toBe(b);
    expect(await verifyPassword("mesma-senha", a)).toBe(true);
    expect(await verifyPassword("mesma-senha", b)).toBe(true);
  });
});
