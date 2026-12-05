import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { createSubscriptionInvoice, registerInvoicePayment } from "@/lib/server/platform";
import { createHomologationCharge } from "@/lib/server/efi-homologation";
import { brl, centsToInput, formatDate, invoiceStatus, methodLabel, toCents } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authed/platform/invoices")({
  component: InvoicesPage,
  head: () => ({ meta: [{ title: "Cobranças · MesaOS central" }] }),
});

function InvoicesPage() {
  const queryClient = useQueryClient();
  const confirmPayment = useServerFn(registerInvoicePayment);
  const createInvoice = useServerFn(createSubscriptionInvoice);
  const createEfiTestCharge = useServerFn(createHomologationCharge);
  const [subscriptionId, setSubscriptionId] = useState("");
  const [amount, setAmount] = useState("");
  const [dueAt, setDueAt] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [creating, setCreating] = useState(false);

  const { data } = useQuery({
    queryKey: ["platform-invoices"],
    queryFn: async () => {
      const [invoices, subscriptions, organizations] = await Promise.all([
        mesaApi.entities.SubscriptionInvoice.list({ sort: "-due_at" }),
        mesaApi.entities.Subscription.list(),
        mesaApi.entities.Organization.list(),
      ]);
      return { invoices, subscriptions, organizations };
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
    queryClient.invalidateQueries({ queryKey: ["platform-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["platform-subscriptions"] });
  };

  const orgName = (id) => (data?.organizations || []).find((org) => org.id === id)?.legal_name || "—";

  const generateHomologation = async () => {
    const subscription = (data?.subscriptions || []).find((item) => item.id === subscriptionId);
    if (!subscription) return toast.error("Selecione uma assinatura.");
    const cents = amount ? toCents(amount) : Number(subscription.amount_cents || 0);
    if (cents <= 0) return toast.error("Informe o valor da cobrança.");
    setCreating(true);
    try {
      await createEfiTestCharge({ data: { organizationId: subscription.organization_id, subscriptionId: subscription.id, planId: subscription.plan_id, amountCents: cents } });
      toast.success("Cobrança de homologação criada na Efí.");
      refresh();
    } catch (error) { toast.error(error?.message || "Não foi possível criar a cobrança de homologação."); }
    finally { setCreating(false); }
  };

  const generate = async (event) => {
    event.preventDefault();
    const subscription = (data?.subscriptions || []).find((item) => item.id === subscriptionId);
    if (!subscription) return toast.error("Selecione uma assinatura.");
    const cents = amount ? toCents(amount) : Number(subscription.amount_cents || 0);
    if (cents <= 0) return toast.error("Informe o valor da cobrança.");
    setCreating(true);
    try {
      await createInvoice({ data: { subscriptionId: subscription.id, amountCents: cents, dueAt: new Date(`${dueAt}T12:00:00`).toISOString() } });
      toast.success("Cobrança gerada.");
      setAmount("");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível gerar a cobrança.");
    } finally {
      setCreating(false);
    }
  };

  const confirm = async (invoiceId, method) => {
    try {
      await confirmPayment({ data: { invoiceId, method } });
      toast.success("Pagamento confirmado e assinatura atualizada.");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível confirmar.");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Financeiro SaaS"
        title="Cobranças"
        description="Dinheiro que o MesaOS recebe dos restaurantes. Separado do financeiro operacional de cada cliente."
      />

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-normal">Cliente</th>
                  <th className="px-4 py-2.5 font-normal">Referência</th>
                  <th className="px-4 py-2.5 font-normal">Vencimento</th>
                  <th className="px-4 py-2.5 font-normal">Situação</th>
                  <th className="px-4 py-2.5 text-right font-normal">Valor</th>
                  <th className="px-4 py-2.5 text-right font-normal"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(data?.invoices || []).map((invoice) => (
                  <tr key={invoice.id} className="text-[12.5px]">
                    <td className="px-4 py-3 font-medium">{orgName(invoice.organization_id)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{invoice.reference || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(invoice.due_at)}</td>
                    <td className="px-4 py-3">
                      <StatusPill map={invoiceStatus} value={invoice.status} />
                    </td>
                    <td className="num px-4 py-3 text-right">{brl(invoice.amount_cents)}</td>
                    <td className="px-4 py-3 text-right">
                      {invoice.status !== "paid" && (
                        <select
                          defaultValue=""
                          onChange={(event) => event.target.value && confirm(invoice.id, event.target.value)}
                          className="rounded-full border border-border bg-background px-2 py-1 text-[10.5px]"
                        >
                          <option value="">confirmar…</option>
                          {["pix", "credit", "debit", "boleto", "manual"].map((method) => (
                            <option key={method} value={method}>
                              {method === "boleto" ? "Boleto" : method === "manual" ? "Manual" : methodLabel[method]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(data?.invoices || []).length === 0 && (
            <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">Nenhuma cobrança emitida.</p>
          )}
        </section>

        <section className="h-fit rounded-xl border border-border bg-card p-4">
          <h2 className="text-[13px] font-medium">Gerar cobrança</h2>
          <form onSubmit={generate} className="mt-3 space-y-3">
            <div className="space-y-1.5">
              <Label>Assinatura</Label>
              <select
                value={subscriptionId}
                onChange={(event) => {
                  setSubscriptionId(event.target.value);
                  const sub = (data?.subscriptions || []).find((item) => item.id === event.target.value);
                  setAmount(sub ? centsToInput(sub.amount_cents) : "");
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
                required
              >
                <option value="">Selecione…</option>
                {(data?.subscriptions || []).map((subscription) => (
                  <option key={subscription.id} value={subscription.id}>
                    {subscription.organization_name || orgName(subscription.organization_id)} · {subscription.plan_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Valor (R$)</Label>
                <Input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
              </div>
              <div className="space-y-1.5">
                <Label>Vencimento</Label>
                <Input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
              </div>
            </div>
            <Button type="submit" className="w-full rounded-full" disabled={creating}>
              {creating ? "Gerando…" : "Gerar cobrança"}
            </Button>
          </form>
          <Button type="button" variant="outline" className="mt-3 w-full rounded-full" disabled={creating} onClick={generateHomologation}>Gerar cobrança Efí (homologação)</Button>
          <p className="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">A cobrança de homologação usa exclusivamente o ambiente sandbox da Efí e não movimenta valores reais.</p>
        </section>
      </div>
    </div>
  );
}