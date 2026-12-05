import crypto from "node:crypto";
import { markSaaSWebhookProcessed, resolveEfiChargeStatus } from "./saas-invoice.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export async function processEfiWebhook({ eventType, externalId, organizationId, payload, signature, db }) {
  const expected = process.env.EFI_WEBHOOK_SECRET;
  const expectedSignature = crypto.createHmac("sha256", expected || "").update(JSON.stringify(payload)).digest("hex");
  if (!expected || !signature || signature.length !== expectedSignature.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) throw fail("Webhook Efí inválido.", 401);
  const accepted = await markSaaSWebhookProcessed({ eventType, externalId, organizationId, payloadHash: crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex") });
  if (!accepted) return { duplicate: true };
  const transactions = await db.entities.EfiTransaction.filter({ external_id: externalId }, { limit: 1 });
  const transaction = transactions[0];
  if (!transaction) throw fail("Transação não encontrada.", 404);
  const status = resolveEfiChargeStatus(payload.status, transaction.status);
  await db.entities.EfiTransaction.update(transaction.id, { status, provider_status: payload.status, confirmed_at: status === "paid" ? new Date().toISOString() : null });
  if (status === "paid") {
    const invoices = await db.entities.SubscriptionInvoice.filter({ organization_id: transaction.organization_id, provider_reference: externalId }, { limit: 1 });
    if (invoices[0]) await db.entities.SubscriptionInvoice.update(invoices[0].id, { status: "PAID", paid_at: new Date().toISOString() });
  }
  return { duplicate: false, status };
}
