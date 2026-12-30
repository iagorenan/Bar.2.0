import { describe, expect, it, vi } from "vitest";
import { createEfiClient } from "../src/lib/server/efi-client.js";
import { efiInvoiceTxid, markSaaSWebhookProcessed, resolveEfiChargeStatus } from "../src/lib/server/saas-invoice.js";

 describe("Efí SaaS — adapter", () => {
  it("recusa configuração sem credenciais", () => {
    expect(() => createEfiClient({ environment: "sandbox", clientId: "", clientSecret: "" })).toThrowError(/não configurada/i);
    expect(() => createEfiClient({ environment: "invalid", clientId: "id", clientSecret: "secret" })).toThrowError(/não configurada/i);
  });

  it("aceita somente ambientes suportados quando configurado", () => {
    const client = createEfiClient({ environment: "sandbox", clientId: "test-id", clientSecret: "test-secret", certificate: Buffer.from("fake-test-certificate"), certificatePassword: "test-only" });
    expect(client).toHaveProperty("authenticate");
    expect(client).toHaveProperty("createCharge");
    expect(client).toHaveProperty("getCharge");
  });
});

describe("Efí SaaS — status", () => {
  it("gera um txid estável e compatível a partir do identificador da fatura", () => {
    const first = efiInvoiceTxid("invoice-01234567-89ab-cdef-0123-456789abcdef");
    expect(first).toBe(efiInvoiceTxid("invoice-01234567-89ab-cdef-0123-456789abcdef"));
    expect(first).toMatch(/^m[a-zA-Z0-9]{1,34}$/);
    expect(first.length).toBeLessThanOrEqual(35);
  });

  it("mapeia confirmação e remoção sem usar valores monetários decimais", () => {
    expect(resolveEfiChargeStatus("CONCLUIDA")).toBe("paid");
    expect(resolveEfiChargeStatus("REMOVIDA_PELO_USUARIO_RECEBEDOR")).toBe("cancelled");
    expect(resolveEfiChargeStatus("ATIVA")).toBe("pending");
    expect(resolveEfiChargeStatus("ATIVA", "paid")).toBe("paid");
  });
});

describe("Efí SaaS — idempotência de webhook", () => {
  it("retorna true na primeira ocorrência e false em duplicata", async () => {
    const query = vi.fn()
      .mockResolvedValueOnce([{}])
      .mockRejectedValueOnce(Object.assign(new Error("duplicado"), { code: "ER_DUP_ENTRY" }));
    const pool = { query };
    expect(await markSaaSWebhookProcessed({ eventType: "pix.paid", externalId: "tx-1", organizationId: "org-1", payloadHash: "hash-1", pool })).toBe(true);
    expect(await markSaaSWebhookProcessed({ eventType: "pix.paid", externalId: "tx-1", organizationId: "org-1", payloadHash: "hash-1", pool })).toBe(false);
  });

  it("recusa evento sem identificador ou hash", async () => {
    await expect(markSaaSWebhookProcessed({ eventType: "pix.paid", externalId: "", payloadHash: "hash" })).rejects.toMatchObject({ status: 400 });
  });
});
