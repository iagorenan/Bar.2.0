import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Clock3, RefreshCw, Search } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { createSubscriptionInvoice, registerInvoicePayment } from "@/lib/server/platform";
import { createHomologationCharge } from "@/lib/server/efi-homologation";
import { brl, centsToInput, formatDate, invoiceStatus, methodLabel, toCents } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusPill from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authed/platform/invoices")({
  component: InvoicesPage,
  head: () => ({ meta: [{ title: "Cobranças · MesaOS central" }] }),
});

const normalizeStatus = (value) => {
  const status = String(value || "").trim().toLowerCase();
  if (["open", "ativa", "active", "ativa"].includes(status)) return "pending";
  if (["concluida", "concluída", "paga"].includes(status)) return "paid";
  if (["canceled", "removida_pelo_usuario_recebedor"].includes(status)) return "cancelled";
  if (["vencida", "expired"].includes(status)) return "overdue";
  return status;
};

function InvoiceStatus({ value }) {
  return <StatusPill map={invoiceStatus} value={normalizeStatus(value)} />;
}

function InvoicesPage() {
  const queryClient = useQueryClient();
  const confirmPayment = useServerFn(registerInvoicePayment);
  const createInvoice = useServerFn(createSubscriptionInvoice);
  const createEfiTestCharge = useServerFn(createHomologationCharge);
  const [subscriptionId, setSubscriptionId] = useState("");
  const [amount, setAmount] = useState("");
  const [dueAt, setDueAt] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [creating, setCreating] = useState(false);
  const [confirmingId, setConfirmingId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [homologationCharge, setHomologationCharge] = useState(null);

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-invoices"],
    queryFn: async () => {
      const [invoices, subscriptions, organizations] = await Promise.all([
        mesaApi.entities.SubscriptionInvoice.list({ sort: "-due_at", limit: 200 }),
        mesaApi.entities.Subscription.list({ sort: "-created_date", limit: 200 }),
        mesaApi.entities.Organization.list({ sort: "legal_name", limit: 500 }),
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
  const invoices = data?.invoices || [];
  const stats = useMemo(() => invoices.reduce((totals, invoice) => {
    const status = normalizeStatus(invoice.status);
    if (status === "paid") {
      totals.paidCount += 1;
      totals.paidCents += Number(invoice.amount_cents || 0);
    } else if (status === "overdue") {
      totals.overdueCount += 1;
    } else if (["pending", "open"].includes(status)) {
      totals.pendingCount += 1;
      totals.pendingCents += Number(invoice.amount_cents || 0);
    }
    return totals;
  }, { paidCount: 0, paidCents: 0, overdueCount: 0, pendingCount: 0, pendingCents: 0 }), [invoices]);

  const visibleInvoices = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return invoices.filter((invoice) => {
      const status = normalizeStatus(invoice.status);
      const matchesStatus = statusFilter === "all" || status === statusFilter;
      const matchesSearch = !term || `${orgName(invoice.organization_id)} ${invoice.reference || ""}`.toLocaleLowerCase("pt-BR").includes(term);
      return matchesStatus && matchesSearch;
    }).sort((a, b) => new Date(b.due_at || 0) - new Date(a.due_at || 0));
  }, [invoices, search, statusFilter, data?.organizations]);

  const generateHomologation = async () => {
    const subscription = (data?.subscriptions || []).find((item) => item.id === subscriptionId);
    if (!subscription) return toast.error("Selecione uma assinatura.");
    const cents = amount ? toCents(amount) : Number(subscription.amount_cents || 0);
    if (cents <= 0) return toast.error("Informe o valor da cobrança.");
    setCreating(true);
    try {
      const transaction = await createEfiTestCharge({ data: { organizationId: subscription.organization_id, subscriptionId: subscription.id, planId: subscription.plan_id, amountCents: cents } });
      setHomologationCharge(transaction);
      toast.success("Cobrança de homologação criada na Efí.");
    } catch (requestError) { toast.error(requestError?.message || "Não foi possível criar a cobrança de homologação."); }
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
    } catch (requestError) {
      toast.error(requestError?.message || "Não foi possível gerar a cobrança.");
    } finally {
      setCreating(false);
    }
  };

  const confirm = async (invoiceId, method) => {
    setConfirmingId(invoiceId);
    try {
      await confirmPayment({ data: { invoiceId, method } });
      toast.success("Pagamento confirmado e assinatura atualizada.");
      refresh();
    } catch (requestError) {
      toast.error(requestError?.message || "Não foi possível confirmar.");
    } finally {
      setConfirmingId("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Financeiro SaaS"
        title="Cobranças"
        description="Acompanhe as mensalidades recebidas pelo MesaOS, confirme pagamentos e emita novas cobranças."
        action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Resumo das cobranças">
        <StatCard label="Em aberto" value={isPending ? "—" : stats.pendingCount} hint={isPending ? "Carregando cobranças" : `${brl(stats.pendingCents)} aguardando pagamento`} />
        <StatCard label="Vencidas" value={isPending ? "—" : stats.overdueCount} hint="Cobranças que precisam de atenção" tone={stats.overdueCount ? "primary" : "default"} />
        <StatCard label="Pagas" value={isPending ? "—" : stats.paidCount} hint={isPending ? "Carregando cobranças" : `${brl(stats.paidCents)} recebidos`} />
      </section>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(19rem,0.8fr)]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label="Lista de cobranças">
          <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">Histórico</h2>
              <p className="mt-1 text-xs text-muted-foreground">{isPending ? "Buscando cobranças…" : `${visibleInvoices.length} de ${invoices.length} cobranças`}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <label className="relative min-w-0 sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar cliente ou referência" className="pl-9" aria-label="Buscar cobrança" />
              </label>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm" aria-label="Filtrar por situação">
                <option value="all">Todas as situações</option>
                <option value="pending">Em aberto</option>
                <option value="overdue">Vencidas</option>
                <option value="paid">Pagas</option>
                <option value="cancelled">Canceladas</option>
              </select>
            </div>
          </div>

          {isError ? (
            <div className="m-4 flex flex-col items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" /><div><p className="text-sm font-medium">Não foi possível carregar as cobranças.</p><p className="mt-1 text-xs text-muted-foreground">{error?.message || "Verifique sua conexão e tente novamente."}</p></div></div>
              <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button>
            </div>
          ) : isPending ? (
            <div className="space-y-3 p-4" role="status" aria-label="Carregando cobranças">
              {[0, 1, 2].map((row) => <div key={row} className="h-12 animate-pulse rounded-lg bg-muted/60" />)}
            </div>
          ) : visibleInvoices.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-muted"><CheckCircle2 className="h-5 w-5 text-muted-foreground" /></div>
              <p className="mt-3 text-sm font-medium">{invoices.length ? "Nenhuma cobrança encontrada" : "Nenhuma cobrança emitida"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{invoices.length ? "Altere a busca ou o filtro de situação." : "As cobranças emitidas aparecerão aqui."}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead><tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground"><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Referência</th><th className="px-4 py-3 font-medium">Vencimento</th><th className="px-4 py-3 font-medium">Situação</th><th className="px-4 py-3 text-right font-medium">Valor</th><th className="px-4 py-3 text-right font-medium">Ação</th></tr></thead>
                <tbody className="divide-y divide-border/70">
                  {visibleInvoices.map((invoice) => {
                    const status = normalizeStatus(invoice.status);
                    const canConfirm = ["pending", "overdue"].includes(status);
                    return <tr key={invoice.id} className="text-[12.5px] transition-colors hover:bg-muted/30">
                      <td className="max-w-48 truncate px-4 py-3 font-medium" title={orgName(invoice.organization_id)}>{orgName(invoice.organization_id)}</td>
                      <td className="max-w-48 truncate px-4 py-3 text-muted-foreground" title={invoice.reference || "—"}>{invoice.reference || "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(invoice.due_at)}</td>
                      <td className="px-4 py-3"><InvoiceStatus value={status} /></td>
                      <td className="num whitespace-nowrap px-4 py-3 text-right font-medium">{brl(invoice.amount_cents)}</td>
                      <td className="px-4 py-3 text-right">{canConfirm ? <select value="" disabled={confirmingId === invoice.id} onChange={(event) => event.target.value && confirm(invoice.id, event.target.value)} className="max-w-32 rounded-lg border border-border bg-background px-2.5 py-2 text-xs disabled:opacity-50" aria-label={`Confirmar pagamento de ${orgName(invoice.organization_id)}`}><option value="">{confirmingId === invoice.id ? "Salvando…" : "Confirmar…"}</option>{["pix", "credit", "debit", "boleto", "manual"].map((method) => <option key={method} value={method}>{method === "boleto" ? "Boleto" : method === "manual" ? "Manual" : methodLabel[method]}</option>)}</select> : <span className="text-xs text-muted-foreground">—</span>}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="h-fit rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4"><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">Nova cobrança</p><h2 className="mt-1 font-display text-lg font-semibold">Gerar cobrança</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Selecione a assinatura e informe valor e vencimento.</p></div>
          <form onSubmit={generate} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="invoice-subscription">Assinatura</Label><select id="invoice-subscription" value={subscriptionId} onChange={(event) => { setSubscriptionId(event.target.value); const sub = (data?.subscriptions || []).find((item) => item.id === event.target.value); setAmount(sub ? centsToInput(sub.amount_cents) : ""); }} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" required><option value="">Selecione uma assinatura</option>{(data?.subscriptions || []).map((subscription) => <option key={subscription.id} value={subscription.id}>{subscription.organization_name || orgName(subscription.organization_id)} · {subscription.plan_name}</option>)}</select></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="invoice-amount">Valor (R$)</Label><Input id="invoice-amount" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0,00" /></div><div className="space-y-1.5"><Label htmlFor="invoice-due-at">Vencimento</Label><Input id="invoice-due-at" type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></div></div>
            <Button type="submit" className="w-full" disabled={creating || isPending}>{creating ? "Gerando…" : "Gerar cobrança"}</Button>
          </form>

          <div className="my-5 border-t border-border" />
          <div className="flex items-start gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Clock3 className="h-4 w-4" /></div><div><p className="text-sm font-medium">Teste Efí em homologação</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Cria uma cobrança de teste no sandbox. Não gera uma fatura de produção nem movimenta valores reais.</p></div></div>
          <Button type="button" variant="outline" className="mt-3 w-full" disabled={creating || isPending} onClick={generateHomologation}>{creating ? "Gerando…" : "Gerar cobrança de teste"}</Button>
          {homologationCharge && <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3 text-xs"><p className="font-medium">Cobrança de teste criada</p><p className="mt-1 text-muted-foreground">Referência: <span className="font-mono">{homologationCharge.external_id || homologationCharge.id}</span></p><p className="mt-1 text-muted-foreground">Valor: {brl(homologationCharge.amount_cents)} · situação: {normalizeStatus(homologationCharge.status)}</p></div>}
        </section>
      </div>
    </div>
  );
}
