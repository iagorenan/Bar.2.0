import crypto from "node:crypto";
import { withTransaction } from "@/lib/db.server";

export const ifoodEventRecordId = (eventId) => {
  const bytes = crypto.createHash("sha256").update(`ifood:${eventId}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export async function persistIfoodEvents(events, integration, { signatureStatus = "not_provided" } = {}) {
  return withTransaction(async (db) => {
    const persisted = [];
    for (const event of events) {
      if (!event?.id || !event?.merchantId) throw Object.assign(new Error("Evento iFood sem identificador ou loja."), { status: 400 });
      if (String(event.merchantId) !== String(integration.external_account_ref)) throw Object.assign(new Error("Evento recebido para uma loja diferente."), { status: 403 });
      const id = ifoodEventRecordId(String(event.id));
      const existing = await db.entities.IntegrationEvent.get(id).catch(() => null);
      if (!existing) {
        try {
          await db.entities.IntegrationEvent.create({
            id,
            organization_id: integration.organization_id,
            establishment_id: integration.establishment_id,
            provider_key: "ifood",
            direction: "inbound",
            event_type: String(event.fullCode || event.code || "unknown").slice(0, 120),
            idempotency_key: String(event.id).slice(0, 160),
            status: "received",
            attempts: 0,
            signature_status: signatureStatus,
            payload: {
              event_id: String(event.id),
              code: String(event.code || ""),
              full_code: String(event.fullCode || ""),
              merchant_id: String(event.merchantId),
              order_id: String(event.orderId || ""),
              created_at: String(event.createdAt || ""),
              sales_channel: String(event.salesChannel || ""),
            },
          });
        } catch (error) {
          if (error.code !== "ER_DUP_ENTRY") throw error;
        }
      }
      persisted.push({ id: String(event.id), recordId: id, type: String(event.fullCode || event.code || "unknown") });
    }
    return persisted;
  });
}
