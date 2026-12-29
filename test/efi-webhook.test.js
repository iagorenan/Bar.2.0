import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { markSaaSWebhookProcessedMock } = vi.hoisted(() => ({ markSaaSWebhookProcessedMock: vi.fn() }));
vi.mock("../src/lib/server/saas-invoice.js", () => ({
  markSaaSWebhookProcessed: markSaaSWebhookProcessedMock,
  resolveEfiChargeStatus: (providerStatus, currentStatus = "pending") => providerStatus === "CONCLUIDA" ? "paid" : currentStatus,
}));

import { processEfiWebhook } from "../src/lib/server/efi-webhook.js";

describe("Efí webhook retry safety", () => {
  beforeEach(() => {
    vi.stubEnv("EFI_WEBHOOK_SECRET", "webhook-test-secret");
    markSaaSWebhookProcessedMock.mockReset().mockResolvedValue(true);
  });

  it("applies the financial state before recording the event as processed", async () => {
    const order = [];
    const transaction = { id: "tx-1", organization_id: "org-1", status: "pending" };
    const db = { entities: {
      EfiTransaction: {
        filter: vi.fn().mockResolvedValue([transaction]),
        update: vi.fn(async () => { order.push("transaction"); }),
      },
      SubscriptionInvoice: { filter: vi.fn().mockResolvedValue([]) },
    } };
    markSaaSWebhookProcessedMock.mockImplementation(async () => { order.push("event"); return true; });
    const payload = { status: "CONCLUIDA" };
    const signature = crypto.createHmac("sha256", "webhook-test-secret").update(JSON.stringify(payload)).digest("hex");

    await expect(processEfiWebhook({ eventType: "pix.paid", externalId: "charge-1", payload, signature, db }))
      .resolves.toMatchObject({ duplicate: false, status: "paid" });
    expect(order).toEqual(["transaction", "event"]);
  });
});
