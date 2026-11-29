import { describe, it, expect } from "vitest";
import { brl, toCents, centsToInput, formatDate, formatDateTime, formatTime, orderStatus, slugify } from "../src/lib/format.js";

describe("format — brl (valores monetários em centavos)", () => {
  it("formata centavos em BRL", () => {
    expect(brl(1099)).toMatch(/10,99/);
    expect(brl(0)).toMatch(/0,00/);
    expect(brl(null)).toMatch(/0,00/);
    expect(brl(undefined)).toMatch(/0,00/);
  });

  it("formata valores grandes", () => {
    expect(brl(123456)).toMatch(/1\.234,56/);
  });
});

describe("format — toCents", () => {
  it("converte número para centavos arredondando", () => {
    expect(toCents(10.99)).toBe(1099);
    expect(toCents(0.1)).toBe(10);
  });

  it("converte string pt-BR para centavos", () => {
    expect(toCents("10,99")).toBe(1099);
    expect(toCents("1.234,56")).toBe(123456);
  });

  it("retorna 0 para valores inválidos", () => {
    expect(toCents("")).toBe(0);
    expect(toCents(null)).toBe(0);
    expect(toCents("abc")).toBe(0);
  });
});

describe("format — centsToInput", () => {
  it("converte centavos para input pt-BR", () => {
    expect(centsToInput(1099)).toBe("10,99");
    expect(centsToInput(0)).toBe("0,00");
  });
});

describe("format — datas em America/Sao_Paulo", () => {
  it("formatDate retorna data dd/mm/aaaa", () => {
    expect(formatDate("2026-11-29T15:00:00Z")).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it("formatDate retorna em dash para vazio", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("")).toBe("—");
  });

  it("formatDateTime inclui hora", () => {
    expect(formatDateTime("2026-11-29T15:00:00Z")).toMatch(/\d{2}\/\d{2}.*\d{2}:\d{2}/);
  });

  it("formatTime retorna apenas hora", () => {
    expect(formatTime("2026-11-29T15:00:00Z")).toMatch(/\d{2}:\d{2}/);
  });
});

describe("format — orderStatus", () => {
  it("possui todas as chaves de status", () => {
    expect(Object.keys(orderStatus)).toEqual(
      expect.arrayContaining(["pending", "paid", "preparing", "ready", "delivered", "cancelled", "refunded", "overdue"])
    );
  });
});

describe("format — slugify", () => {
  it("remove acentos e normaliza", () => {
    expect(slugify("Restaurante São João")).toBe("restaurante-sao-joao");
    expect(slugify("  Mesa 01  ")).toBe("mesa-01");
    expect(slugify("")).toBe("");
  });

  it("limita a 40 caracteres", () => {
    const long = slugify("a".repeat(100));
    expect(long.length).toBeLessThanOrEqual(40);
  });
});
