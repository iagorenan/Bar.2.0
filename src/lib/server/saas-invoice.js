import crypto from "node:crypto";
import { createEfiClient } from "./efi-client.js";
import { loadEfiPixCertificate } from "./efi-pix-transfer.js";
import { getEfiCredentials } from "./efi-credentials.js";
import { getPool, withTransaction } from "../db.server.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export const resolveEfiChargeStatus = (providerStatus, currentStatus = "pending") => {
  if (providerStatus === "CONCLUIDA") return "paid";
  if (providerStatus === "REMOVIDA_PELO_USUARIO_RECEBEDOR") return "cancelled";
  return currentStatus;
};

export async function createSaaSInvoice({ organizationId, subscriptionId, planId, amountCents, description = "Assinatura SaaS MesaOS", txid = crypto.randomUUID().replaceAll("-", "").slice(0, 35) }) {
  if (!organizationId || !subscriptionId || !planId || !Number.isInteger(amountCents) || amountCents <= 0) throw fail("Dados de cobrança SaaS inválidos.", 400);
  const db = { entities: {} };
  const service = (await import("../db.server.js")).createEntityClient({ serviceRole: true });
  const existing = await service.entities.EfiTransaction.filter({ idempotency_key: txid }, { limit: 1 });
  if (existing[0]) return existing[0];
  const organization = await service.entities.Organization.get(organizationId);
  if (!organization) throw fail("Organização não encontrada.", 404);
  const credentials = await getEfiCredentials(service);
  if (!process.env.EFI_PIX_KEY) throw fail("Configure EFI_PIX_KEY com a chave Pix recebedora do MesaOS.", 503);
  const client = createEfiClient({ ...credentials, certificate: await loadEfiPixCertificate(), certificatePassword: process.env.EFI_PIX_CERT_PASSWORD });
  const charge = await client.createCharge({ txid, amountCents, description, customer: { pixKey: process.env.EFI_PIX_KEY } });
  const transaction = {
    id: crypto.randomUUID(),
    organization_id: organizationId,
    subscription_id: subscriptionId,
    plan_id: planId,
    provider: "efi",
    idempotency_key: txid,
    external_id: charge.txid || txid,
    amount_cents: amountCents,
    status: "pending",
    provider_status: charge.status || "ATIVA",
    charge_payload: charge,
    created_at: new Date().toISOString(),
  };
  await service.entities.EfiTransaction.create(transaction);
  return transaction;
}

export async function getSaaSInvoiceStatus(transactionId) {
  const service = (await import("../db.server.js")).createEntityClient({ serviceRole: true });
  const transaction = await service.entities.EfiTransaction.get(transactionId);
  if (!transaction) throw fail("Transação não encontrada.", 404);
  if (!transaction.external_id) return transaction;
  const credentials = await getEfiCredentials(service);
  const client = createEfiClient({ ...credentials, certificate: await loadEfiPixCertificate(), certificatePassword: process.env.EFI_PIX_CERT_PASSWORD });
  const charge = await client.getCharge(transaction.external_id);
  const status = resolveEfiChargeStatus(charge.status, transaction.status);
  if (status !== transaction.status) await service.entities.EfiTransaction.update(transaction.id, { status, provider_status: charge.status, last_provider_payload: charge, confirmed_at: status === "paid" ? new Date().toISOString() : null });
  return { ...transaction, status, provider_status: charge.status };
}

export async function markSaaSWebhookProcessed({ eventType, externalId, organizationId, payloadHash, pool: providedPool }) {
  if (!eventType || !externalId || !payloadHash) throw fail("Evento Efí inválido.", 400);
  const pool = providedPool || getPool();
  try {
    await pool.query("INSERT INTO mesa_saas_finance_events (id, event_type, external_id, organization_id, payload_hash) VALUES (?, ?, ?, ?, ?)", [crypto.randomUUID(), eventType, externalId, organizationId || null, payloadHash]);
    return true;
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return false;
    throw error;
  }
}
