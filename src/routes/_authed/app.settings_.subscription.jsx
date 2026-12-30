import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { changePlan } from "@/lib/server/workspace";
import { getSmartPosAddonStatus, requestSmartPosAddons } from "@/lib/server/smartpos-addons";
import { createCustomerEfiCharge } from "@/lib/server/customer-billing";
import { brl, formatDate, invoiceStatus, subscriptionLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusPill from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { DELIVERY_PROVIDERS } from "@/lib/delivery-integrations";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/settings_/subscription")({
  component: SubscriptionPage,
  head: () => ({ meta: [{ title: "Minha assinatura · MesaOS" }] }),
});

function SubscriptionPage() {
  const { subscription, plan, organization, establishments, integrations, refresh } = useWorkspace();
  const requestChange = useServerFn(changePlan);
  const fetchSmartPosAddon = useServerFn(getSmartPosAddonStatus);
  const requestSmartPos = useServerFn(requestSmartPosAddons);
  const createEfiCharge = useServerFn(createCustomerEfiCharge);
  const [payment, setPayment] = useState(null);
  const [cycle, setCycle] = useState("monthly");
  const [smartPosQuantity, setSmartPosQuantity] = useState(1);
  const smartPosQuery = useQuery({ queryKey: ["smartpos-addon", organization?.id], enabled: Boolean(organization?.id), queryFn: () => fetchSmartPosAddon({ data: {} }) });
  const smartPos = smartPosQuery.data || null;
  const refetchSmartPos = smartPosQuery.refetch;
  const [busy, setBusy] = useState(false);

  const plansQuery = useQuery({
    queryKey: ["plans"],
    queryFn: async () => (await mesaApi.entities.Plan.list({ sort: "sort_order" })).filter((item) => item.status === "active"),
  });
  const plans = plansQuery.data || [];

  const invoicesQuery = useQuery({
    queryKey: ["invoices", organization?.id],
    enabled: Boolean(organization?.id),
    queryFn: async () => {
      const page = await mesaApi.entities.SubscriptionInvoice.filter(
        { organization_id: organization.id },
        { sort: "-due_at", limit: 24 },
      );
      return page.items;
    },
  });
  const invoices = invoicesQuery.data || [];
  const refetchInvoices = invoicesQuery.refetch;

  const payInvoice = async (invoiceId, method) => {
    setBusy(true);
    try { setPayment(await createEfiCharge({ data: { invoiceId, method } })); toast.success("Cobrança gerada."); } catch (error) { toast.error(error?.message || "Não foi possível gerar a cobrança."); }
    finally { setBusy(false); }
  };

  const requestMachines = async () => {
    setBusy(true);
    try {
      await requestSmartPos({ data: { quantity: smartPosQuantity } });
      await refetchSmartPos();
      toast.success("Solicitação enviada para análise.");
    } catch (error) { toast.error(error?.message || "Não foi possível solicitar máquinas."); }
    finally { setBusy(false); }
  };

  const change = async (planId) => {
    setBusy(true);
    try {
      const result = await requestChange({ data: { planId, billingCycle: cycle } });
      toast.success(`Plano alterado. Cobrança de ${brl(result.amountCents)} gerada.`);
      refresh();
      refetchInvoices();
    } catch (error) {
      toast.error(error?.message || "Não foi possível alterar o plano.");
    } finally {
      setBusy(false);
    }
  };

  const features = plan?.features || [];

  return (
    <div>
      <PageHeader
        eyebrow="Conta"
        title="Minha assinatura"
        description="Plano contratado, limites e histórico de cobranças do MesaOS."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Plano" value={plan?.name || "—"} hint={subscription ? subscriptionLabel[subscription.status]?.label : "sem assinatura"} />
        <StatCard label="Mensalidade" value={brl(subscription?.amount_cents || 0)} hint={subscription?.billing_cycle === "annual" ? "ciclo anual" : "ciclo mensal"} tone="primary" />
        <StatCard
          label="Próxima cobrança"
          value={formatDate(subscription?.next_billing_at)}
          hint={subscription?.status === "TRIALING" ? "fim do período de teste" : "renovação automática"}
        />
        <StatCard
          label="Estabelecimentos"
          value={`${establishments.length}/${plan?.establishment_limit ?? 1}`}
          hint={`até ${plan?.user_limit ?? 3} usuários`}
        />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Cobranças</h2>
            <span className="text-[11px] text-muted-foreground">{invoices.length}</span>
          </header>
          {invoicesQuery.isError ? <ErrorState title="Não foi possível carregar as cobranças." message={invoicesQuery.error?.message} onRetry={refetchInvoices} /> : invoicesQuery.isPending ? <LoadingState label="Carregando cobranças…" /> : invoices.length === 0 ? (
            <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">
              Nenhuma cobrança emitida. Durante o teste não há faturamento.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
              {invoices.map((invoice) => (
                <li key={invoice.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[12.5px] font-medium">{invoice.reference || "Mensalidade"}</p>
                    <p className="text-[10.5px] text-muted-foreground">vence {formatDate(invoice.due_at)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill map={invoiceStatus} value={invoice.status} />
                    <span className="num text-[12.5px]">{brl(invoice.amount_cents)}</span>
                    {invoice.status !== "PAID" && <><Button size="sm" variant="outline" disabled={busy} onClick={() => payInvoice(invoice.id, "pix")}>Pix</Button><Button size="sm" variant="outline" disabled title="Emissão de boleto ainda não está disponível">Boleto indisponível</Button></>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {payment && <div className="border-t border-border px-4 py-3 text-xs"><p className="font-medium">Cobrança {payment.method === "pix" ? "Pix" : "boleto"} gerada.</p>{payment.pixCopyPaste && <textarea readOnly className="mt-2 w-full rounded-lg border border-input bg-background p-2" value={payment.pixCopyPaste} />}{payment.barcode && <p className="mt-2 break-all">Código de barras: {payment.barcode}</p>}{payment.link && <a className="mt-2 inline-block text-primary underline" href={payment.link} target="_blank" rel="noreferrer">Abrir cobrança</a>}</div>}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-medium">Alterar plano</h2>
            <div className="flex rounded-full border border-border p-0.5">
              {["monthly", "annual"].map((key) => (
                <button
                  key={key}
                  onClick={() => setCycle(key)}
                  className={`rounded-full px-2.5 py-1 text-[10.5px] ${cycle === key ? "bg-foreground text-background" : "text-muted-foreground"}`}
                >
                  {key === "monthly" ? "mensal" : "anual"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {plansQuery.isError ? <ErrorState title="Não foi possível carregar os planos." message={plansQuery.error?.message} onRetry={plansQuery.refetch} /> : plansQuery.isPending ? <LoadingState label="Carregando planos…" /> : plans
              .filter((p) => p.status !== "archived")
              .map((option) => {
                const price = cycle === "annual" ? option.annual_price_cents : option.monthly_price_cents;
                const current = plan?.id === option.id;
                return (
                  <div
                    key={option.id}
                    className={`rounded-xl border p-3 ${current ? "border-primary bg-primary/5" : "border-border"}`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-[12.5px] font-medium">{option.name}</p>
                      <span className="num text-[12px] text-muted-foreground">{brl(price)}</span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                      {option.establishment_limit} estabelecimento(s) · {option.user_limit} usuários
                    </p>
                    {current ? (
                      <p className="mt-2 text-[10.5px] uppercase tracking-[0.12em] text-primary">plano atual</p>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 w-full rounded-full"
                        disabled={busy}
                        onClick={() => change(option.id)}
                      >
                        trocar para {option.name}
                      </Button>
                    )}
                  </div>
                );
              })}
          </div>
          <p className="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">
            A troca gera uma cobrança pendente. O acesso completo é liberado quando o financeiro do MesaOS confirma o
            pagamento — a confirmação nunca acontece só pela interface.
          </p>
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-border bg-card px-4 py-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Smart POS ConnectTEF</p>
        <p className="mt-1 text-xs text-muted-foreground">Seu plano inclui {smartPos?.included ?? plan?.device_limit ?? 1} máquina. Máquinas adicionais custam R$ 30,00 por unidade.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3"><div><label htmlFor="smartpos-quantity" className="text-xs font-medium">Máquinas adicionais</label><input id="smartpos-quantity" type="number" min="1" max="100" value={smartPosQuantity} onChange={(event) => setSmartPosQuantity(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} className="mt-1 block h-9 w-28 rounded-md border border-input bg-background px-3 text-sm" /></div><Button className="rounded-full" disabled={busy} onClick={requestMachines}>Solicitar ({brl((smartPos?.priceCents ?? 3000) * smartPosQuantity)})</Button></div>
        {smartPos?.pending > 0 && <p className="mt-2 text-xs text-amber-700">{smartPos.pending} máquina(s) aguardando aprovação do financeiro.</p>}
      </section>

      <section className="mt-4 rounded-xl border border-border bg-card px-4 py-3">
         <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Add-ons e integrações</p>
        <p className="mt-1 text-xs text-muted-foreground">Conectores externos ficam em sandbox até que a configuração seja validada pelo servidor.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {DELIVERY_PROVIDERS.map((provider) => {
            const current = integrations.find((item) => item.provider_key === provider.key);
            return <div key={provider.key} className="rounded-lg border border-border/70 p-3">
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{provider.name}</span><StatusPill status={current?.status || "sandbox"} /></div>
              <p className="mt-1 text-[11px] text-muted-foreground">{provider.key === "ifood" ? "Credenciais próprias por estabelecimento, pedidos e eventos." : "Conector sandbox; ainda não envia dados ao provedor."}</p>
              {provider.key === "ifood"
                ? <Link to="/app/delivery" className="mt-3 inline-flex h-9 items-center rounded-full border border-input px-4 text-sm font-medium hover:bg-accent">Configurar iFood</Link>
                : <p className="mt-3 text-xs text-muted-foreground">Disponibilidade real ainda não habilitada.</p>}
            </div>;
          })}
        </div>
      </section>

      {features.length > 0 && (
        <section className="mt-4 rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Módulos incluídos</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {features.map((feature) => (
              <span key={feature} className="rounded-full bg-secondary px-2.5 py-0.5 text-[10.5px] text-foreground/70">
                {feature}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
