import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { authorize } from "@/lib/server/authorization";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const schema = z.object({ documentType: z.enum(["nfce", "nfe", "nfse"]), idempotencyKey: z.string().min(1).max(120), amountCents: z.number().int().positive(), customerName: z.string().max(120).optional(), serviceDescription: z.string().max(500).optional() });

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
