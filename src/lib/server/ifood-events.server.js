import crypto from "node:crypto";
import { withTransaction } from "@/lib/db.server";

export const ifoodEventRecordId = (eventId) => {
  const bytes = crypto.createHash("sha256").update(`ifood:${eventId}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const moneyCents = (value) => Math.max(0, Math.round(Number(value || 0) * 100));

export async function importIfoodPlacedOrders(events, integration, fetchOrder) {
  let imported = 0;
  for (const event of events) {
    const type = String(event.fullCode || event.code || "").toUpperCase();
    if (!event.orderId || !/(ORDER_)?PLACED$|^PLC$/.test(type)) continue;
    const orderId = String(event.orderId);
    const details = await fetchOrder(orderId);
    if (!details?.id || String(details.id) !== orderId || String(details.merchant?.id || event.merchantId) !== String(integration.external_account_ref)) {
      throw Object.assign(new Error("Os detalhes do pedido iFood não correspondem à loja vinculada."), { status: 502 });
    }
    const id = ifoodEventRecordId(`order:${integration.external_account_ref}:${orderId}`);
    const paymentId = ifoodEventRecordId(`payment:${integration.external_account_ref}:${orderId}`);
    const lines = (Array.isArray(details.items) ? details.items : []).map((item, index) => {
      const quantity = Math.max(1, Number(item.quantity || 1));
      const options = (Array.isArray(item.options) ? item.options : []).map((option) => ({
        name: [option.groupName, option.name].filter(Boolean).join(": "),
        price_cents: moneyCents(option.price),
      }));
      const total = moneyCents(item.totalPrice ?? item.price ?? (Number(item.unitPrice || 0) * quantity));
      const unit = quantity ? Math.max(0, Math.round((total - options.reduce((sum, option) => sum + option.price_cents, 0) * quantity) / quantity)) : 0;
      return {
        product_id: `ifood:${String(item.externalCode || item.id || index)}`,
        name: String(item.name || "Item iFood").slice(0, 160), quantity,
        unit_price_cents: unit, addons: options, notes: String(item.observations || "").slice(0, 240),
        sector: "kitchen", total_cents: total, track_stock: false,
      };
    });
    if (!lines.length) throw Object.assign(new Error("Pedido iFood sem itens; o evento não foi confirmado para permitir nova tentativa."), { status: 409 });
    const total = moneyCents(details.total?.orderAmount ?? details.total?.subTotal);
    const subtotal = moneyCents(details.total?.subTotal ?? lines.reduce((sum, item) => sum + item.total_cents, 0));
    const deliveryFee = moneyCents(details.total?.deliveryFee);
    const prepaid = Math.min(total || subtotal + deliveryFee, moneyCents(details.payments?.prepaid));
    const pending = moneyCents(details.payments?.pending);
    const paymentStatus = prepaid > 0 && pending > 0 ? "PARTIAL" : prepaid > 0 ? "PAID" : "PENDING";
    const address = details.delivery?.deliveryAddress || details.delivery?.address || {};
    const deliveryAddress = String(address.formattedAddress || [address.streetName || address.street, address.streetNumber || address.number, address.complement, address.neighborhood, address.city, address.state, address.postalCode]
      .map((part) => String(part || "").trim()).filter(Boolean).join(", ")).slice(0, 500);
    try {
      await withTransaction(async (tx) => {
        await tx.entities.Order.create({
          id, organization_id: integration.organization_id, establishment_id: integration.establishment_id,
          code: String(details.displayId || `IF-${orderId.slice(-8)}`).slice(0, 40), channel: "DELIVERY", status: "PENDING",
          payment_status: paymentStatus, delivery_type: String(details.orderType || "DELIVERY").toUpperCase() === "TAKEOUT" ? "pickup" : "delivery",
          tab_id: "", table_label: "", items: lines, subtotal_cents: subtotal, delivery_fee_cents: deliveryFee,
          discount_cents: moneyCents(details.total?.benefits), total_cents: total || subtotal + deliveryFee,
          paid_cents: prepaid, payment_method: (details.payments?.methods || []).map((method) => method.method).filter(Boolean).join(", "),
          customer_name: String(details.customer?.name || "").slice(0, 100), notes: String(details.extraInfo || "").slice(0, 500),
          delivery_address: deliveryAddress,
          external_provider: "ifood", external_order_id: orderId,
          external_merchant_id: String(details.merchant?.id || integration.external_account_ref),
          external_delivery_by: String(details.delivery?.deliveredBy || details.deliveredBy || ""),
          external_order_status: String(details.status || "PLACED"), external_created_at: String(details.createdAt || event.createdAt || ""),
          external_payment_pending_cents: pending,
          created_by_name: "iFood",
        });
        if (prepaid > 0) await tx.entities.Payment.create({
          id: paymentId, organization_id: integration.organization_id, establishment_id: integration.establishment_id,
          order_id: id, tab_id: "", amount_cents: prepaid, currency: "BRL", method: "ifood", provider: "ifood",
          status: "PAID", paid_at: String(details.createdAt || event.createdAt || new Date().toISOString()),
          notes: "Pagamento pré-pago confirmado pela API iFood.",
        });
      });
      imported += 1;
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") continue;
      throw error;
    }
  }
  return imported;
}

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
      const fullCode = String(event.fullCode || event.code || "").toUpperCase();
      if (event.orderId) {
        const orders = await db.entities.Order.filter({ organization_id: integration.organization_id, establishment_id: integration.establishment_id, external_provider: "ifood", external_order_id: String(event.orderId) }, { limit: 1 });
        const order = orders[0];
        if (order) {
          const operationalStatus = /ORDER_CONFIRMED$/.test(fullCode) ? "CONFIRMED"
            : /PREPARATION_STARTED$/.test(fullCode) ? "PREPARING"
              : /READY_TO_PICKUP$/.test(fullCode) ? "READY"
                : /ORDER_DISPATCHED$/.test(fullCode) ? "DELIVERED"
                  : /ORDER_CONCLUDED$/.test(fullCode) ? "COMPLETED" : "";
          if (operationalStatus) await db.entities.Order.update(order.id, { status: operationalStatus, external_order_status: fullCode, ifood_pending_action: "" });
          else if (/ORDER_CANCELLED$|ORDER_CANCELLATION_ACCEPTED$/.test(fullCode)) {
            const payments = await db.entities.Payment.filter({ order_id: order.id, status: "PAID" });
            for (const payment of payments) await db.entities.Payment.update(payment.id, { status: "REFUND_REQUIRED", refund_requested_at: new Date().toISOString(), refund_reason: "Cancelamento confirmado pelo iFood; conciliar devolução externa" });
            await db.entities.Order.update(order.id, { status: "CANCELLED", payment_status: Number(order.paid_cents || 0) > 0 ? "REFUND_REQUIRED" : "CANCELLED", paid_cents: 0, external_order_status: fullCode, ifood_pending_action: "" });
          }
          else if (/CANCELLATION_REQUEST_FAILED$/.test(fullCode)) await db.entities.Order.update(order.id, { status: "PENDING", external_order_status: fullCode, ifood_pending_action: "" });
          else if (/CANCELLATION_REQUEST_REJECTED$/.test(fullCode)) await db.entities.Order.update(order.id, { external_order_status: fullCode, ifood_pending_action: "" });
          else if (/CANCEL|REJECT|FAILED/.test(fullCode)) await db.entities.Order.update(order.id, { external_order_status: fullCode });
          let shippingStatus = "";
          if (/ASSIGN_DRIVER/.test(fullCode)) shippingStatus = "ASSIGNED";
          else if (/REQUEST_DRIVER_FAILED/.test(fullCode)) shippingStatus = "FAILED";
          else if (/DELIVERY_CANCELLATION_REQUEST_ACCEPTED/.test(fullCode)) shippingStatus = "CANCELLED";
          else if (/DELIVERY_CANCELLATION_REQUEST_REJECTED/.test(fullCode)) shippingStatus = "ASSIGNED";
          else if (/DELIVERY_CANCELLATION_REQUESTED/.test(fullCode)) shippingStatus = "CANCELLATION_REQUESTED";
          else if (/REQUEST_DRIVER/.test(fullCode)) shippingStatus = "REQUESTED";
          if (shippingStatus) await db.entities.Order.update(order.id, { ifood_shipping_status: shippingStatus, ifood_shipping_metadata: event.metadata || {}, ...(shippingStatus === "ASSIGNED" ? { ifood_shipping_assigned_at: new Date().toISOString() } : {}) });
        }
      }
      persisted.push({ id: String(event.id), recordId: id, type: String(event.fullCode || event.code || "unknown") });
    }
    return persisted;
  });
}
