import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createSaaSInvoice, efiInvoiceTxid } from "@/lib/server/saas-invoice";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

async function customerContext(context) {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user?.organization_id || !["CLIENT_OWNER", "CLIENT_ADMIN"].includes(user.staff_role)) throw fail("Somente o responsável da organização pode pagar a assinatura.", 403);
  return { db, user };
}

export const createCustomerEfiCharge = createServerFn({ method: "POST" })
  .validator(z.object({ invoiceId: z.string().min(1).max(64), method: z.enum(["pix", "boleto"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    if (data.method !== "pix") throw fail("A emissão de boleto ainda não está disponível. Gere a cobrança por Pix.", 501);
    const { db, user } = await customerContext(context);
    const invoice = await db.entities.SubscriptionInvoice.get(data.invoiceId);
    if (!invoice || invoice.organization_id !== user.organization_id) throw fail("Cobrança não encontrada.", 404);
    if (["paid", "paga"].includes(String(invoice.status || "").toLowerCase())) throw fail("Esta cobrança já foi paga.", 409);
    const subscription = await db.entities.Subscription.filter({ organization_id: user.organization_id }, { limit: 1 });
    const current = subscription[0];
    if (!current) throw fail("Assinatura não encontrada.", 404);
    const txid = efiInvoiceTxid(invoice.id);
    const transaction = await createSaaSInvoice({ organizationId: user.organization_id, subscriptionId: current.id, planId: current.plan_id, amountCents: Number(invoice.amount_cents || 0), txid, description: `${data.method === "pix" ? "Pix" : "Boleto"} — ${invoice.reference || "Assinatura MesaOS"}` });
    await db.entities.SubscriptionInvoice.update(invoice.id, { provider: "efi", provider_reference: transaction.external_id, status: "pending", payment_method: data.method });
    return { transactionId: transaction.id, method: data.method, amountCents: transaction.amount_cents, externalId: transaction.external_id, pixCopyPaste: transaction.charge_payload?.pixCopiaECola || "", barcode: transaction.charge_payload?.codigoBarras || "", link: transaction.charge_payload?.link || transaction.charge_payload?.location || "", status: transaction.status };
  });
