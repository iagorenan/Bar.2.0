import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { brl, formatDateTime, subscriptionLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusPill from "@/components/common/StatusPill";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/platform/dashboard")({
  component: PlatformDashboard,
  head: () => ({ meta: [{ title: "Visão geral · MesaOS central" }] }),
});

function PlatformDashboard() {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["platform-dashboard"],
    refetchInterval: 45000,
    queryFn: async () => {
      const [organizations, establishments, subscriptions, invoices, audit] = await Promise.all([
        mesaApi.entities.Organization.list(),
        mesaApi.entities.Establishment.list(),
        mesaApi.entities.Subscription.list(),
        mesaApi.entities.SubscriptionInvoice.list(),
        mesaApi.entities.PlatformAuditLog.list({ sort: "-created_date", limit: 8 }),
      ]);
      return { organizations, establishments, subscriptions, invoices, audit };
    },
  });

  const subscriptions = data?.subscriptions || [];
  const invoices = data?.invoices || [];
  const countBy = (status) => subscriptions.filter((item) => item.status === status).length;

  const mrr = subscriptions
    .filter((item) => item.status === "ACTIVE")
    .reduce((sum, item) => sum + (item.billing_cycle === "annual" ? Number(item.amount_cents || 0) / 12 : Number(item.amount_cents || 0)), 0);
  const arr = mrr * 12;
  const overdue = invoices.filter((invoice) => ["pending", "overdue"].includes(invoice.status));
  const overdueAmount = overdue.reduce((sum, invoice) => sum + Number(invoice.amount_cents || 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Portal central"
        title="Visão geral do MesaOS"
        description="Base de clientes, receita recorrente e saúde das assinaturas."
      />

      {isError && !data ? <ErrorState title="Não foi possível carregar a visão geral." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando os indicadores do Portal Central…" /> : null}

      {!isError && !isPending && <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="MRR" value={isPending ? "—" : brl(mrr)} hint="Receita recorrente mensal" tone="primary" />
        <StatCard label="ARR" value={isPending ? "—" : brl(arr)} hint="Projeção anual" />
        <StatCard label="Organizações" value={isPending ? "—" : data?.organizations?.length || 0} hint={isPending ? "Carregando base" : `${data?.establishments?.length || 0} estabelecimentos`} />
        <StatCard label="Em aberto" value={isPending ? "—" : brl(overdueAmount)} hint={isPending ? "Carregando cobranças" : `${overdue.length} cobranças pendentes`} />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-[13px] font-medium">Assinaturas por situação</h2>
          <ul className="mt-3 space-y-2">
            {Object.keys(subscriptionLabel).map((status) => {
              const total = countBy(status);
              const share = subscriptions.length ? Math.round((total / subscriptions.length) * 100) : 0;
              return (
                <li key={status}>
                  <div className="flex items-center justify-between text-[12px]">
                    <StatusPill map={subscriptionLabel} value={status} />
                    <span className="num text-muted-foreground">
                      {total} · {share}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-secondary">
                    <div className="h-1.5 rounded-full bg-primary" style={{ width: `${share}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Atividade administrativa</h2>
            <Link to="/platform/audit" className="text-[11px] text-muted-foreground hover:text-foreground">
              ver auditoria
            </Link>
          </header>
          {(data?.audit?.items || []).length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-muted-foreground">Nenhuma ação registrada ainda.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {data.audit.items.map((log) => (
                <li key={log.id} className="px-4 py-2.5">
                  <p className="text-[12px] font-medium">{log.action}</p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {log.actor_email} · {formatDateTime(log.created_date)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-4 grid gap-3 sm:grid-cols-3">
        <Link to="/platform/organizations" className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30">
          <p className="text-[13px] font-medium">Organizações</p>
          <p className="mt-1 text-[11px] text-muted-foreground">cadastrar cliente, suspender, reativar</p>
        </Link>
        <Link to="/platform/subscriptions" className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30">
          <p className="text-[13px] font-medium">Assinaturas</p>
          <p className="mt-1 text-[11px] text-muted-foreground">ativar, renovar, cancelar</p>
        </Link>
        <Link to="/platform/invoices" className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30">
          <p className="text-[13px] font-medium">Cobranças</p>
          <p className="mt-1 text-[11px] text-muted-foreground">financeiro SaaS e confirmação de pagamento</p>
        </Link>
      </section>
      </>}
    </div>
  );
}
