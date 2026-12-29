import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createEntityClient, withTransaction } from "@/lib/db.server";
import { decryptEfiCredential, encryptEfiCredential, getEfiCredentials } from "@/lib/server/efi-credentials";
import { createEfiPixTransferClient, hasEfiPixCertificate, loadEfiPixCertificate } from "@/lib/server/efi-pix-transfer";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const requireSaasAdmin = async (context) => {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user || user.role !== "admin") throw fail("Acesso exclusivo ao Portal Central.", 403);
  return { db, user };
};

export const getEfiIntegrationStatus = createServerFn({ method: "POST" }).validator(z.object({}).optional()).middleware([requireUser]).handler(async ({ context }) => {
  const { db } = await requireSaasAdmin(context);
  const configs = await db.entities.EfiIntegrationConfig.filter({ scope: "saas" }, { limit: 1 });
  const config = configs[0];
  return { enabled: Boolean(config?.enabled), environment: config?.environment || "sandbox", configured: Boolean(String(config?.client_id_ciphertext || "").startsWith("v1:") && String(config?.client_secret_ciphertext || "").startsWith("v1:")), certificateConfigured: await hasEfiPixCertificate(), payerKeyConfigured: Boolean(process.env.EFI_PIX_PAYER_KEY), receiverKeyConfigured: Boolean(process.env.EFI_PIX_KEY), last_test_at: config?.last_test_at || null };
});

export const saveEfiIntegrationConfig = createServerFn({ method: "POST" }).validator(z.object({ environment: z.enum(["sandbox", "production"]), clientId: z.string().min(1).max(240), clientSecret: z.string().min(1).max(240), enabled: z.boolean() })).middleware([requireUser]).handler(async ({ data, context }) => {
  const { db, user } = await requireSaasAdmin(context);
  const current = (await db.entities.EfiIntegrationConfig.filter({ scope: "saas" }, { limit: 1 }))[0];
  const payload = { scope: "saas", environment: data.environment, client_id_ciphertext: encryptEfiCredential(data.clientId), client_secret_ciphertext: encryptEfiCredential(data.clientSecret), enabled: data.enabled, updated_by: user.id, updated_at: new Date().toISOString() };
  if (current) await db.entities.EfiIntegrationConfig.update(current.id, payload); else await db.entities.EfiIntegrationConfig.create({ id: crypto.randomUUID(), ...payload });
  return { ok: true };
});

const vendorSafe = (vendor) => {
  const { pix_key_ciphertext, ...safe } = vendor;
  return safe;
};

export const getSaaSVendorFinance = createServerFn({ method: "POST" }).validator(z.object({}).optional()).middleware([requireUser]).handler(async ({ context }) => {
  const { db } = await requireSaasAdmin(context);
  const [vendors, commissions, payouts, organizations] = await Promise.all([
    db.entities.SaaSVendor.list({ sort: "name", limit: 500 }),
    db.entities.SaaSCommission.list({ sort: "-created_date", limit: 1000 }),
    db.entities.SaaSPayout.list({ sort: "-created_date", limit: 500 }),
    db.entities.Organization.list({ sort: "name", limit: 1000 }),
  ]);
  const certReady = await hasEfiPixCertificate();
  let credentialsReady = false;
  try { await getEfiCredentials(db); credentialsReady = true; } catch { /* Status da configuração é mostrado sem retornar segredos. */ }
  const vendorNames = new Map(vendors.map((vendor) => [vendor.id, vendor.name]));
  return { vendors: vendors.map(vendorSafe), commissions, payouts: payouts.map((payout) => ({ ...payout, vendor_name: vendorNames.get(payout.vendor_id) || "Vendedor" })), organizations: organizations.map(({ id, name, legal_name, vendor_id }) => ({ id, name: name || legal_name || "Organização", vendor_id: vendor_id || "" })), pixReady: certReady && credentialsReady && Boolean(process.env.EFI_PIX_CERT_PASSWORD && process.env.EFI_PIX_PAYER_KEY) };
});

export const createSaaSVendor = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().email().max(254).or(z.literal("")).optional(), document: z.string().trim().max(30).optional(), pixKey: z.string().trim().min(1).max(200), commissionRate: z.number().min(0).max(100), active: z.boolean() }))
  .middleware([requireUser]).handler(async ({ data, context }) => {
    const { db } = await requireSaasAdmin(context);
    const duplicate = await db.entities.SaaSVendor.filter({ pix_key_hint: data.pixKey.slice(-4) }, { limit: 10 });
    if (duplicate.some((vendor) => vendor.active && vendor.name.trim().toLowerCase() === data.name.trim().toLowerCase())) throw fail("Já existe um vendedor ativo com este nome e final de chave Pix.", 409);
    const vendor = await db.entities.SaaSVendor.create({ id: crypto.randomUUID(), name: data.name.trim(), email: data.email || "", document: data.document || "", pix_key_ciphertext: encryptEfiCredential(data.pixKey), pix_key_hint: data.pixKey.slice(-4), commission_rate_bps: Math.round(data.commissionRate * 100), active: data.active, created_by: context.user.id });
    return vendorSafe(vendor);
  });

export const createSaaSCommission = createServerFn({ method: "POST" })
  .validator(z.object({ vendorId: z.string().min(1).max(64), amountCents: z.number().int().min(1).max(1000000000), reference: z.string().trim().min(1).max(240), description: z.string().max(240).optional() }))
  .middleware([requireUser]).handler(async ({ data, context }) => {
    const { db } = await requireSaasAdmin(context);
    const vendor = await db.entities.SaaSVendor.get(data.vendorId);
    if (!vendor?.active) throw fail("Vendedor não encontrado ou inativo.", 404);
    return db.entities.SaaSCommission.create({ id: crypto.randomUUID(), vendor_id: vendor.id, amount_cents: data.amountCents, reference: data.reference, description: data.description || "", status: "available", created_by: context.user.id });
  });

export const assignSaaSVendorToOrganization = createServerFn({ method: "POST" })
  .validator(z.object({ organizationId: z.string().min(1).max(64), vendorId: z.string().max(64) }))
  .middleware([requireUser]).handler(async ({ data, context }) => {
    const { db } = await requireSaasAdmin(context);
    const organization = await db.entities.Organization.get(data.organizationId);
    if (!organization) throw fail("Organização não encontrada.", 404);
    if (data.vendorId) {
      const vendor = await db.entities.SaaSVendor.get(data.vendorId);
      if (!vendor?.active) throw fail("Vendedor não encontrado ou inativo.", 404);
    }
    await db.entities.Organization.update(organization.id, { vendor_id: data.vendorId || "" });
    return { ok: true };
  });

export const prepareSaaSPayout = createServerFn({ method: "POST" })
  .validator(z.object({ vendorId: z.string().min(1).max(64) }))
  .middleware([requireUser]).handler(async ({ data, context }) => {
    await requireSaasAdmin(context);
    return withTransaction(async (tx) => {
      const vendor = await tx.entities.SaaSVendor.get(data.vendorId);
      if (!vendor?.active) throw fail("Vendedor não encontrado ou inativo.", 404);
      const pending = await tx.entities.SaaSPayout.filter({ vendor_id: vendor.id, status: { $in: ["pending_approval", "sending", "processing", "under_review"] } });
      if (pending.length) throw fail("Este vendedor já possui um repasse em aberto.", 409);
      const available = await tx.entities.SaaSCommission.filter({ vendor_id: vendor.id, status: "available" });
      const commissions = available.filter((item) => item.organization_id == null || String(item.organization_id) === "");
      const amountCents = commissions.reduce((sum, item) => sum + Number(item.amount_cents || 0), 0);
      if (!amountCents) throw fail("Não há comissões disponíveis para repasse.", 409);
      const payout = await tx.entities.SaaSPayout.create({ id: crypto.randomUUID(), vendor_id: vendor.id, amount_cents: amountCents, commission_ids: commissions.map((item) => item.id), status: "pending_approval", created_by: context.user.id, id_envio: crypto.randomUUID().replaceAll("-", "").slice(0, 35) });
      for (const commission of commissions) await tx.entities.SaaSCommission.update(commission.id, { status: "reserved", payout_id: payout.id });
      return payout;
    });
  });

export const approveSaaSPayout = createServerFn({ method: "POST" })
  .validator(z.object({ payoutId: z.string().min(1).max(64) }))
  .middleware([requireUser]).handler(async ({ data, context }) => {
    await requireSaasAdmin(context);
    const service = createEntityClient({ serviceRole: true });
    const payout = await service.entities.SaaSPayout.get(data.payoutId);
    if (!payout || payout.status !== "pending_approval") throw fail("Repasse não encontrado ou já processado.", 409);
    const vendor = await service.entities.SaaSVendor.get(payout.vendor_id);
    if (!vendor?.pix_key_ciphertext) throw fail("Chave Pix do vendedor indisponível.", 409);
    const certificatePassword = process.env.EFI_PIX_CERT_PASSWORD;
    const payerKey = process.env.EFI_PIX_PAYER_KEY;
    if (!certificatePassword || !payerKey) throw fail("Configure EFI_PIX_CERT_PASSWORD e EFI_PIX_PAYER_KEY no servidor antes de enviar repasses.", 503);
    const credentials = await getEfiCredentials(service);
    const certificate = await loadEfiPixCertificate();
    const client = createEfiPixTransferClient({ ...credentials, certificate, certificatePassword });
    await service.entities.SaaSPayout.update(payout.id, { status: "sending", approved_by: context.user.id, approved_at: new Date().toISOString() });
    try {
      const receiverKey = decryptEfiCredential(vendor.pix_key_ciphertext);
      const transfer = await client.sendPix({ idEnvio: payout.id_envio, amountCents: Number(payout.amount_cents), payerKey, receiverKey, receiverDocument: vendor.document, description: `Repasse MesaOS ${payout.id.slice(0, 8)}` });
      await service.entities.SaaSPayout.update(payout.id, { status: "processing", provider_status: transfer.status || "processing", provider_payload: transfer });
      return { ok: true, status: "processing", providerStatus: transfer.status || "processing" };
    } catch (error) {
      await service.entities.SaaSPayout.update(payout.id, { status: "under_review", last_error: String(error?.message || "Falha ao enviar Pix.").slice(0, 500) });
      throw fail("Não foi possível confirmar o resultado do Pix. O repasse foi colocado em revisão para evitar envio duplicado.", error?.status || 502);
    }
  });

export const refreshSaaSPayout = createServerFn({ method: "POST" })
  .validator(z.object({ payoutId: z.string().min(1).max(64) }))
  .middleware([requireUser]).handler(async ({ data, context }) => {
    await requireSaasAdmin(context);
    const service = createEntityClient({ serviceRole: true });
    const payout = await service.entities.SaaSPayout.get(data.payoutId);
    if (!payout || !["processing", "under_review", "sending"].includes(payout.status)) throw fail("Repasse não está aguardando confirmação da Efí.", 409);
    const credentials = await getEfiCredentials(service);
    const client = createEfiPixTransferClient({ ...credentials, certificate: await loadEfiPixCertificate(), certificatePassword: process.env.EFI_PIX_CERT_PASSWORD });
    const result = await client.getSentPix(payout.id_envio);
    const providerStatus = String(result.status || result.situacao || "");
    const status = /REALIZADO|CONCLUIDO|CONCLUÍDO|PAGO/i.test(providerStatus) ? "paid" : /NAO_REALIZADO|NÃO_REALIZADO|FALHA|DEVOLVIDO/i.test(providerStatus) ? "failed" : "processing";
    await service.entities.SaaSPayout.update(payout.id, { status, provider_status: providerStatus, provider_payload: result, ...(status === "paid" ? { paid_at: new Date().toISOString() } : {}) });
    if (status === "paid" || status === "failed") {
      for (const commissionId of payout.commission_ids || []) {
        const commission = await service.entities.SaaSCommission.get(commissionId).catch(() => null);
        if (commission) await service.entities.SaaSCommission.update(commission.id, { status: status === "paid" ? "paid" : "available", payout_id: status === "paid" ? payout.id : "" });
      }
    }
    return { status, providerStatus };
  });
