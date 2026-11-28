import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { createEntityClient, withTransaction } from "@/lib/db.server";
import { z } from "zod";
import { registerSmartPosTerminal } from "@/lib/server/terminals";

const json = (body, status = 200) => Response.json(body, { status });
async function readJson(request, maxBytes = 256 * 1024) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks, size).toString("utf8")); } catch { return null; }
}
const constantTimeEqual = (actual, expected) => {
  const a = Buffer.from(actual || "");
  const b = Buffer.from(expected || "");
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
};
const eventRecordId = (eventId) => {
  const hash = crypto.createHash("sha256").update(eventId).digest("hex").slice(0, 32);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
};

async function applyPaymentResult(tx, payment, type, data) {
  if (!["PENDING", "PROCESSING", "REQUIRES_RECONCILIATION"].includes(payment.status)) return;
  if (type === "pagamento.recusado") {
    await tx.entities.Payment.update(payment.id, { status: "FAILED", notes: JSON.stringify({ connecttef: data }) });
    return;
  }
  if (type !== "pagamento.aprovado") return;
  const amount = Number(data.valorCentavos);
  if (!Number.isSafeInteger(amount) || amount !== Number(payment.amount_cents)) {
    await tx.entities.Payment.update(payment.id, { status: "REQUIRES_RECONCILIATION", notes: JSON.stringify({ connecttef: data, reason: "Valor do webhook difere do valor solicitado." }) });
    return;
  }
  const target = payment.order_id
    ? await tx.entities.Order.get(payment.order_id).catch(() => null)
    : payment.tab_id ? await tx.entities.Tab.get(payment.tab_id).catch(() => null) : null;
  if (!target || target.organization_id !== payment.organization_id || target.establishment_id !== payment.establishment_id) {
    await tx.entities.Payment.update(payment.id, { status: "REQUIRES_RECONCILIATION", notes: JSON.stringify({ connecttef: data, reason: "Pedido ou comanda não encontrado no estabelecimento." }) });
    return;
  }
  const balance = payment.order_id
    ? Number(target.total_cents || 0) - Number(target.paid_cents || 0)
    : Number(target.subtotal_cents || 0) - Number(target.paid_cents || 0);
  if (amount > balance) {
    await tx.entities.Payment.update(payment.id, { status: "REQUIRES_RECONCILIATION", notes: JSON.stringify({ connecttef: data, reason: "Pagamento aprovado após o saldo ter sido quitado ou reduzido." }) });
    return;
  }
  const now = new Date().toISOString();
  await tx.entities.Payment.update(payment.id, {
    status: "PAID", paid_at: now,
    method: ({ credito: "credit", debito: "debit", pix: "pix", voucher: "voucher" })[data.formaPagamento] || payment.method,
    notes: JSON.stringify({ connecttef: data, referencia: data.referencia, autorizacao: data.autorizacao || {} }),
  });
  const cashSession = payment.cash_session_id
    ? await tx.entities.CashSession.get(payment.cash_session_id).catch(() => null)
    : (await tx.entities.CashSession.filter({ organization_id: payment.organization_id, establishment_id: payment.establishment_id, status: "open" }))[0];
  if (cashSession && cashSession.organization_id === payment.organization_id && cashSession.establishment_id === payment.establishment_id) await tx.entities.CashSession.update(cashSession.id, { sales_cents: Number(cashSession.sales_cents || 0) + amount });
  if (payment.order_id) {
    const order = await tx.entities.Order.get(payment.order_id).catch(() => null);
    if (!order || order.organization_id !== payment.organization_id || order.establishment_id !== payment.establishment_id) return;
    const paid = Number(order.paid_cents || 0) + amount;
    await tx.entities.Order.update(order.id, { paid_cents: paid, payment_status: paid >= Number(order.total_cents || 0) ? "PAID" : "PARTIAL" });
    if (order.tab_id) await updateTabPayment(tx, order.tab_id, payment, amount, now);
  } else if (payment.tab_id) await updateTabPayment(tx, payment.tab_id, payment, amount, now);
}

async function updateTabPayment(tx, tabId, payment, amount, now) {
  const tab = await tx.entities.Tab.get(tabId).catch(() => null);
  if (!tab || tab.organization_id !== payment.organization_id || tab.establishment_id !== payment.establishment_id) return;
  const paid = Number(tab.paid_cents || 0) + amount;
  const closing = paid >= Number(tab.subtotal_cents || 0);
  await tx.entities.Tab.update(tab.id, { paid_cents: paid, ...(closing ? { status: "closed", closed_at: now } : {}) });
  if (closing) {
    const table = await tx.entities.DiningTable.get(tab.table_id).catch(() => null);
    if (table && table.organization_id === payment.organization_id && table.establishment_id === payment.establishment_id) await tx.entities.DiningTable.update(table.id, { status: "free" });
    for (const order of await tx.entities.Order.filter({ tab_id: tab.id })) if (order.status !== "CANCELLED") await tx.entities.Order.update(order.id, { payment_status: "PAID" });
  }
}

async function applyRefund(tx, payment, amount, now) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return;
  const refunded = Number(payment.refunded_cents || 0) + amount;
  if (refunded > Number(payment.amount_cents || 0)) return;
  await tx.entities.Payment.update(payment.id, { refunded_cents: refunded, status: refunded >= Number(payment.amount_cents) ? "REFUNDED" : "PAID" });
  if (payment.cash_session_id) {
    const cashSession = await tx.entities.CashSession.get(payment.cash_session_id).catch(() => null);
    if (cashSession && cashSession.organization_id === payment.organization_id && cashSession.establishment_id === payment.establishment_id) await tx.entities.CashSession.update(cashSession.id, { sales_cents: Math.max(0, Number(cashSession.sales_cents || 0) - amount) });
  }
  let orderId = payment.order_id;
  if (orderId) {
    const order = await tx.entities.Order.get(orderId).catch(() => null);
    if (order && order.organization_id === payment.organization_id && order.establishment_id === payment.establishment_id) {
      const paid = Math.max(0, Number(order.paid_cents || 0) - amount);
      await tx.entities.Order.update(order.id, { paid_cents: paid, payment_status: paid >= Number(order.total_cents || 0) ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING" });
      if (order.tab_id) await reduceTabPayment(tx, order.tab_id, payment, amount, now);
    }
  } else if (payment.tab_id) await reduceTabPayment(tx, payment.tab_id, payment, amount, now);
}

async function reduceTabPayment(tx, tabId, payment, amount, now) {
  const tab = await tx.entities.Tab.get(tabId).catch(() => null);
  if (!tab || tab.organization_id !== payment.organization_id || tab.establishment_id !== payment.establishment_id) return;
  const paid = Math.max(0, Number(tab.paid_cents || 0) - amount);
  const reopen = paid < Number(tab.subtotal_cents || 0) && tab.status === "closed";
  await tx.entities.Tab.update(tab.id, { paid_cents: paid, ...(reopen ? { status: "open", closed_at: "" } : {}) });
  if (reopen) {
    const table = await tx.entities.DiningTable.get(tab.table_id).catch(() => null);
    const otherOpenTabs = await tx.entities.Tab.filter({ table_id: tab.table_id, status: "open" });
    if (!otherOpenTabs.some((item) => item.id !== tab.id) && table && table.organization_id === payment.organization_id && table.establishment_id === payment.establishment_id) await tx.entities.DiningTable.update(table.id, { status: "occupied" });
  }
}

async function handleWebhook(request, body) {
  const db = createEntityClient();
  const eventId = String(request.headers.get("x-connecttef-event-id") || body.id || "").trim();
  const eventType = String(request.headers.get("x-connecttef-event-type") || body.tipo || "").trim();
  const data = body.dados && typeof body.dados === "object" ? body.dados : {};
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!eventId || eventId.length > 160 || !eventType || eventType.length > 100 || !data.referencia) return json({ error: "Evento ConnectTEF incompleto." }, 400);
  const priorForAuth = await db.entities.IntegrationEvent.get(eventRecordId(eventId)).catch(() => null);
  const paymentForAuth = (await db.entities.Payment.filter({ provider: "connecttef", provider_transaction_id: data.referencia }))[0];
  const operationForAuth = (await db.entities.IntegrationEvent.filter({ provider_key: "connecttef", direction: "outbound", idempotency_key: data.referencia }))[0];
  const tenantForAuth = paymentForAuth || operationForAuth;
  const organization = tenantForAuth?.organization_id
    ? await db.entities.Organization.get(tenantForAuth.organization_id).catch(() => null)
    : (priorForAuth?.organization_id ? await db.entities.Organization.get(priorForAuth.organization_id).catch(() => null) : null);
  const expectedToken = organization?.connecttef_webhook_token || process.env.CONNECTTEF_WEBHOOK_TOKEN || "";
  if (!expectedToken || !constantTimeEqual(token, expectedToken)) return json({ error: "Webhook ConnectTEF não autorizado." }, 401);

  try {
    await withTransaction(async (tx) => {
      const prior = await tx.entities.IntegrationEvent.get(eventRecordId(eventId)).catch(() => null);
      if (prior) return;
      const payload = { ...body, received_at: new Date().toISOString() };
      const payment = (await tx.entities.Payment.filter({ provider: "connecttef", provider_transaction_id: data.referencia }))[0];
      const operation = (await tx.entities.IntegrationEvent.filter({ provider_key: "connecttef", direction: "outbound", idempotency_key: data.referencia }))[0];
      const tenant = payment || operation;
      await tx.entities.IntegrationEvent.create({
        id: eventRecordId(eventId), provider_key: "connecttef", direction: "inbound", event_type: eventType,
        idempotency_key: eventId, status: tenant ? "processed" : "ignored", attempts: 1,
        signature_status: "verified", payload, organization_id: tenant?.organization_id || "", establishment_id: tenant?.establishment_id || "",
      });
      if (payment) await applyPaymentResult(tx, payment, eventType, data);
      if (operation && eventType.startsWith("estorno.")) {
        const amountMatches = eventType !== "estorno.aprovado" || Number(data.valorCentavos) === Number(operation.payload?.amountCents);
        const status = eventType === "estorno.aprovado" && amountMatches ? "processed" : "failed";
        await tx.entities.IntegrationEvent.update(operation.id, { status, last_error: eventType === "estorno.falhou" ? data.resultadoSmartPOS?.mensagemOperador || data.status || "Estorno falhou." : "" });
        if (eventType === "estorno.aprovado" && !amountMatches) await tx.entities.IntegrationEvent.update(operation.id, { last_error: "Valor confirmado pelo webhook difere do valor solicitado; requer conciliação." });
        if (eventType === "estorno.aprovado" && amountMatches && operation.payload?.paymentId) {
          const original = await tx.entities.Payment.get(operation.payload.paymentId).catch(() => null);
          if (original && original.organization_id === operation.organization_id && original.establishment_id === operation.establishment_id) {
            let originalNotes = {};
            try { originalNotes = typeof original.notes === "string" ? JSON.parse(original.notes) : (original.notes || {}); } catch { originalNotes = {}; }
            const refundAmount = Number(data.valorCentavos || operation.payload.amountCents || 0);
            if (refundAmount > Number(original.amount_cents || 0) - Number(original.refunded_cents || 0)) {
              await tx.entities.IntegrationEvent.update(operation.id, { status: "failed", last_error: "O total estornado ultrapassaria o valor aprovado; requer conciliação." });
            } else {
              await applyRefund(tx, original, refundAmount, new Date().toISOString());
              await tx.entities.Payment.update(original.id, { notes: JSON.stringify({ ...originalNotes, lastRefund: data }) });
            }
          }
        }
      }
      if (operation && eventType.startsWith("impressao.")) {
        await tx.entities.IntegrationEvent.update(operation.id, { status: eventType === "impressao.concluida" ? "processed" : "failed", last_error: eventType === "impressao.falhou" ? data.resultadoSmartPOS?.mensagemOperador || data.status || "Impressão falhou." : "", payload: { ...(operation.payload || {}), result: data } });
      }
      if (operation?.event_type === "smartpos.qrcode" && eventType === "smartpos.identificado") {
        const expectedDocument = String(operation.payload?.documentoCliente || "").replace(/\D/g, "");
        const receivedDocument = String(data.documentoCliente || "").replace(/\D/g, "");
        const establishment = await tx.entities.Establishment.get(operation.establishment_id).catch(() => null);
        if (typeof data.smartposId === "string" && data.smartposId.trim() && expectedDocument && receivedDocument === expectedDocument && establishment?.organization_id === operation.organization_id) {
          try {
            await registerSmartPosTerminal(tx, operation.organization_id, establishment.id, data.smartposId, data.numeroSerieTerminal || "");
          } catch (error) {
            await tx.entities.IntegrationEvent.update(operation.id, { status: "failed", last_error: error.message, payload: { ...(operation.payload || {}), identified: data } });
            return;
          }
          await tx.entities.Establishment.update(establishment.id, {
            connecttef_smartpos_id: String(data.smartposId),
            connecttef_document: expectedDocument,
            connecttef_terminal_serial: String(data.numeroSerieTerminal || ""),
            connecttef_acquirer: String(data.adquirente || ""),
          });
          await tx.entities.IntegrationEvent.update(operation.id, { status: "processed", payload: { ...(operation.payload || {}), identified: data } });
        } else {
          await tx.entities.IntegrationEvent.update(operation.id, { status: "failed", last_error: "Dados do Smart POS identificado não conferem com o QR deste estabelecimento.", payload: { ...(operation.payload || {}), identified: data } });
        }
      }
    });
    return json({ ok: true });
  } catch (error) {
    // Duplicate event IDs can race; the stable primary key makes retries safe.
    if (error?.code === "ER_DUP_ENTRY") return json({ ok: true, duplicate: true });
    throw error;
  }
}

async function handle({ request, params }) {
  try {
    if (params.action === "webhook" && request.method === "GET") return json({ ok: true, service: "mesaos", endpoint: "connecttef-webhook" });
    if (request.method !== "POST") return json({ error: "Metodo nao permitido." }, 405);
    if (params.action !== "webhook") return json({ error: "Use a operacao autenticada de configuracao do Smart POS." }, 410);
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "JSON invalido." }, 400);
    const parsed = z.object({ id: z.string().max(160).optional(), tipo: z.string().max(100).optional(), dados: z.record(z.string(), z.unknown()).optional() }).passthrough().safeParse(body);
    if (!parsed.success) return json({ error: "Evento ConnectTEF invalido." }, 400);
    return await handleWebhook(request, parsed.data);
  } catch (error) {
    return json({ error: error.message || "Falha na requisicao ConnectTEF." }, error.status || 500);
  }
}

export const Route = createFileRoute("/api/connecttef/$action")({ server: { handlers: { GET: handle, POST: handle } } });
