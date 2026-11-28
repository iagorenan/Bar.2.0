import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { hashPassword, verifyPassword } from "../src/lib/db.server.js";

describe("hashPassword / verifyPassword (unit)", () => {
  it("gera salt:hash no formato correto", async () => {
    const stored = await hashPassword("senha-teste");
    const [salt, hash] = stored.split(":");
    expect(salt).toBeTruthy();
    expect(hash).toBeTruthy();
    expect(salt.length).toBe(32); // 16 bytes hex
    expect(hash.length).toBe(128); // 64 bytes hex
  });

  it("verifica senha correta com sucesso", async () => {
    const stored = await hashPassword("senha-super-segura-123");
    const ok = await verifyPassword("senha-super-segura-123", stored);
    expect(ok).toBe(true);
  });

  it("rejeita senha incorreta", async () => {
    const stored = await hashPassword("senha-correta");
    const ok = await verifyPassword("senha-incorreta", stored);
    expect(ok).toBe(false);
  });

  it("rejeita hash malformado", async () => {
    expect(await verifyPassword("senha", "sem-colon")).toBe(false);
    expect(await verifyPassword("senha", "")).toBe(false);
    expect(await verifyPassword("senha", null)).toBe(false);
    expect(await verifyPassword("senha", undefined)).toBe(false);
  });

  it("hashes diferentes para mesma senha (salt aleatório)", async () => {
    const a = await hashPassword("mesma-senha");
    const b = await hashPassword("mesma-senha");
    expect(a).not.toBe(b);
    expect(await verifyPassword("mesma-senha", a)).toBe(true);
    expect(await verifyPassword("mesma-senha", b)).toBe(true);
  });

  it("senha curta é aceita (sem validação de comprimento no hash)", async () => {
    const stored = await hashPassword("12");
    const ok = await verifyPassword("12", stored);
    expect(ok).toBe(true);
  });
});