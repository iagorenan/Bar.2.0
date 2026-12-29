import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { authorize } from "@/lib/server/authorization";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const schema = z.object({ documentType: z.enum(["nfce", "nfe", "nfse"]), idempotencyKey: z.string().min(1).max(120), amountCents: z.number().int().positive(), customerName: z.string().max(120).optional(), serviceDescription: z.string().max(500).optional() });

export const listFiscalDocuments = createServerFn({ method: "POST" }).validator(z.object({}).optional()).middleware([requireUser]).handler(async ({ context }) => {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user?.organization_id || !user.establishment_id) throw fail("Estabelecimento fiscal não autorizado.", 403);
  await authorize(db, user, "fiscal.view");
  return db.entities.FiscalDocument.filter({ organization_id: user.organization_id, establishment_id: user.establishment_id }, { sort: "-created_date", limit: 100 });
});

export const enqueueFiscalDocument = createServerFn({ method: "POST" }).validator(schema).middleware([requireUser]).handler(async ({ data, context }) => {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user?.organization_id || !user.establishment_id) throw fail("Estabelecimento fiscal não autorizado.", 403);
  await authorize(db, user, "fiscal.issue");
  const existing = await db.entities.FiscalDocument.filter({ organization_id: user.organization_id, establishment_id: user.establishment_id, document_type: data.documentType, idempotency_key: data.idempotencyKey }, { limit: 1 });
  if (existing[0]) return existing[0];
  const endpoint = process.env.FISCAL_SERVICE_URL;
  const token = process.env.FISCAL_SERVICE_TOKEN;
  if (!endpoint || !token) throw fail("Serviço fiscal não configurado.", 503);
  const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", "x-fiscal-token": token }, body: JSON.stringify({ ...data, organizationId: user.organization_id, establishmentId: user.establishment_id }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw fail(result.error || "Falha no serviço fiscal.", response.status);
  return db.entities.FiscalDocument.create({ id: crypto.randomUUID(), organization_id: user.organization_id, establishment_id: user.establishment_id, document_type: data.documentType, environment: "homologation", idempotency_key: data.idempotencyKey, status: result.status || "queued", amount_cents: data.amountCents, payload: data, response: result });
});

export const cancelFiscalDocument = createServerFn({ method: "POST" })
  .validator(z.object({ documentId: z.string().min(1).max(64), reason: z.string().trim().min(5).max(500) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const user = await db.entities.User.get(context.user.id);
    if (!user?.organization_id || !user.establishment_id) throw fail("Estabelecimento fiscal não autorizado.", 403);
    await authorize(db, user, "fiscal.cancel");
    const document = await db.entities.FiscalDocument.get(data.documentId);
    if (!document || document.organization_id !== user.organization_id || document.establishment_id !== user.establishment_id) throw fail("Documento fiscal não encontrado.", 404);
    if (["cancelled", "canceled"].includes(String(document.status).toLowerCase())) return document;
    const endpoint = process.env.FISCAL_CANCEL_URL;
    const token = process.env.FISCAL_SERVICE_TOKEN;
    if (!endpoint || !token) throw fail("O serviço fiscal não configurou um endpoint de cancelamento (FISCAL_CANCEL_URL). Nenhum cancelamento foi enviado.", 503);
    const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", "x-fiscal-token": token }, body: JSON.stringify({ documentId: document.id, idempotencyKey: document.idempotency_key, reason: data.reason, organizationId: user.organization_id, establishmentId: user.establishment_id }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw fail(result.error || "O serviço fiscal recusou o cancelamento.", response.status);
    return db.entities.FiscalDocument.update(document.id, { status: result.status || "cancelled", cancellation_reason: data.reason, cancellation_response: result, cancelled_at: new Date().toISOString() });
  });
