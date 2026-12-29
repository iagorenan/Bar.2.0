import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { RefreshCw, Search } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { setSubscriptionStatus } from "@/lib/server/platform";
import { brl, formatDate, subscriptionLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusPill from "@/components/common/StatusPill";
import { ErrorState, EmptyState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authed/platform/subscriptions")({
  component: SubscriptionsPage,
  head: () => ({ meta: [{ title: "Assinaturas · MesaOS central" }] }),
});

const statuses = ["TRIALING", "ACTIVE", "PENDING", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"];

function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const changeStatus = useServerFn(setSubscriptionStatus);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const { data: subscriptions = [], isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-subscriptions"],
    queryFn: () => mesaApi.entities.Subscription.list({ sort: "-created_date", limit: 500 }),
  });

  const apply = async (subscriptionId, status) => {
    setBusy(true);
    try {
      await changeStatus({ data: { subscriptionId, status } });
      toast.success("Assinatura atualizada.");
      queryClient.invalidateQueries({ queryKey: ["platform-subscriptions"] });
      queryClient.invalidateQueries({ queryKey: ["platform-dashboard"] });
    } catch (requestError) {
      toast.error(requestError?.message || "Não foi possível atualizar.");
    } finally { setBusy(false); }
  };

  const total = subscriptions.filter((item) => item.status === "ACTIVE").reduce((sum, item) => sum + (item.billing_cycle === "annual" ? Number(item.amount_cents || 0) / 12 : Number(item.amount_cents || 0)), 0);
  const activeCount = subscriptions.filter((item) => item.status === "ACTIVE").length;
  const visibleSubscriptions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return subscriptions.filter((item) => !term || `${item.organization_name || ""} ${item.organization_id || ""} ${item.plan_name || ""}`.toLocaleLowerCase("pt-BR").includes(term));
  }, [subscriptions, search]);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Comercial" title="Assinaturas" description="Planos, renovações e situação de acesso dos clientes." action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>} />
      {!isError && <div className="grid gap-3 sm:grid-cols-2"><StatCard label="Assinaturas ativas" value={isPending ? "—" : activeCount} hint={isPending ? "Carregando assinaturas" : `${subscriptions.length} contratos no total`} /><StatCard label="Receita mensal ativa" value={isPending ? "—" : brl(total)} hint="Anuais convertidas para média mensal" tone="primary" /></div>}
      {isError ? <ErrorState title="Não foi possível carregar as assinaturas." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando assinaturas…" /> : (
        <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold">Contratos</h2><p className="mt-1 text-xs text-muted-foreground">{visibleSubscriptions.length} de {subscriptions.length} assinaturas</p></div><label className="relative min-w-0 sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar cliente ou plano" className="pl-9" aria-label="Buscar assinaturas" /></label></div>
          {visibleSubscriptions.length === 0 ? <EmptyState title={subscriptions.length ? "Nenhuma assinatura corresponde à busca" : "Nenhuma assinatura cadastrada"} description={subscriptions.length ? "Tente outro termo." : "As assinaturas dos clientes aparecerão aqui."} /> : <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left"><thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Organização</th><th className="px-4 py-3 font-medium">Plano</th><th className="px-4 py-3 font-medium">Ciclo</th><th className="px-4 py-3 font-medium">Valor</th><th className="px-4 py-3 font-medium">Próxima cobrança</th><th className="px-4 py-3 font-medium">Situação e ação</th></tr></thead><tbody className="divide-y divide-border/70">{visibleSubscriptions.map((subscription) => <tr key={subscription.id} className="text-xs transition-colors hover:bg-muted/25"><td className="px-4 py-3"><p className="font-medium">{subscription.organization_name || subscription.organization_id?.slice(0, 8) || "—"}</p><p className="mt-0.5 text-[11px] text-muted-foreground">Início {formatDate(subscription.started_at)}</p></td><td className="px-4 py-3 text-muted-foreground">{subscription.plan_name || "—"}</td><td className="px-4 py-3 text-muted-foreground">{subscription.billing_cycle === "annual" ? "Anual" : "Mensal"}</td><td className="num whitespace-nowrap px-4 py-3">{brl(subscription.amount_cents)}</td><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(subscription.next_billing_at || subscription.trial_ends_at)}</td><td className="px-4 py-3"><div className="flex items-center gap-2"><StatusPill map={subscriptionLabel} value={subscription.status} /><select value={subscription.status} disabled={busy} onChange={(event) => apply(subscription.id, event.target.value)} className="rounded-lg border border-border bg-background px-2 py-2 text-xs" aria-label={`Alterar situação de ${subscription.organization_name || "assinatura"}`}>{statuses.map((status) => <option key={status} value={status}>{subscriptionLabel[status].label}</option>)}</select></div></td></tr>)}</tbody></table></div>}
        </section>
      )}
    </div>
  );
}
