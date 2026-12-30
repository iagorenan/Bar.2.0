import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl, formatTime, orderStatus, paymentStatus, channelLabel, callLabel, subscriptionLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusPill from "@/components/common/StatusPill";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/dashboard")({
  component: DashboardPage,
  head: () => ({ meta: [{ title: "Visão geral · MesaOS" }] }),
});

const startOfToday = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString();

export default function DashboardPage() {
  const { establishment, subscription, loading } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const since = startOfToday();

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["dashboard", establishmentId, since],
    enabled: Boolean(establishmentId),
    refetchInterval: 30000,
    queryFn: async () => {
      const [orders, payments, tables, tabs, calls] = await Promise.all([
        mesaApi.entities.Order.filter({ establishment_id: establishmentId, created_date: { $gte: since } }, { sort: "-created_date", limit: 100 }),
        mesaApi.entities.Payment.filter({ establishment_id: establishmentId, status: "PAID", paid_at: { $gte: since } }),
        mesaApi.entities.DiningTable.filter({ establishment_id: establishmentId }),
        mesaApi.entities.Tab.filter({ establishment_id: establishmentId, status: "open" }),
        mesaApi.entities.ServiceCall.filter(
          { establishment_id: establishmentId, status: { $in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } },
          { sort: "created_date", limit: 20 },
        ),
      ]);
      return { orders: orders.items, payments, tables, tabs, calls: calls.items };
    },
  });

  const completeCall = useMutation({
    mutationFn: (id) => mesaApi.entities.ServiceCall.update(id, { status: "COMPLETED" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  if (loading) return <LoadingState label="Carregando o restaurante…" />;
  if (isError) return <div><PageHeader eyebrow="Visão geral" title={`Bom dia, ${establishment?.name || "restaurante"}.`} description="O que está acontecendo na operação agora." /><ErrorState title="Não foi possível carregar os dados da operação." message={error?.message} onRetry={refetch} /></div>;
  if (isPending) return <div><PageHeader eyebrow="Visão geral" title={`Bom dia, ${establishment?.name || "restaurante"}.`} description="O que está acontecendo na operação agora." /><LoadingState label="Carregando pedidos, caixa e chamados…" /></div>;

  const orders = data?.orders || [];
  const payments = data?.payments || [];
  const revenue = payments.reduce((sum, p) => sum + Number(p.amount_cents || 0), 0);
  const openOrders = orders.filter((o) => !["COMPLETED", "CANCELLED", "DELIVERED"].includes(o.status));
  const ticket = payments.length ? Math.round(revenue / payments.length) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Visão geral"
        title={`Bom dia, ${establishment?.name || "restaurante"}.`}
        description="O que está acontecendo na operação agora."
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/app/pos" className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              Abrir PDV
            </Link>
            <Link to="/app/orders" className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Ver pedidos
            </Link>
          </div>
        }
      />

      {subscription && ["TRIALING", "PAST_DUE", "SUSPENDED", "PENDING"].includes(subscription.status) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-subtle bg-surface-subtle px-4 py-3">
          <p className="text-[13px] text-foreground/80">
            Assinatura <StatusPill map={subscriptionLabel} value={subscription.status} /> — próxima cobrança em{" "}
            {subscription.next_billing_at ? new Date(subscription.next_billing_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—"}.
          </p>
          <Link to="/app/settings/subscription" className="text-[12px] text-primary hover:underline">
            gerenciar assinatura
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Recebido hoje" value={brl(revenue)} hint={`${payments.length} transações`} tone="primary" />
        <StatCard label="Pedidos hoje" value={orders.length} hint={`${openOrders.length} em andamento`} />
        <StatCard label="Ticket médio" value={brl(ticket)} hint="por transação confirmada" />
        <StatCard
          label="Mesas abertas"
          value={`${data?.tabs?.length || 0}/${data?.tables?.length || 0}`}
          hint="comandas em aberto"
        />
      </div>

      <div className="mt-8 grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <section className="min-w-0 rounded-xl border border-line-subtle bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-line-subtle px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-semibold">Pedidos recentes</h2>
            <Link to="/app/orders" className="text-[11px] text-muted-foreground hover:text-foreground">
              ver todos
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">
              Nenhum pedido hoje ainda. Abra o PDV ou compartilhe o QR Code das mesas.
            </p>
          ) : (
              <ul className="divide-y divide-line-subtle">
              {orders.slice(0, 8).map((order) => (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {order.code} · {channelLabel[order.channel] || order.channel}
                      {order.table_label ? ` · ${order.table_label}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatTime(order.created_date)} · {order.items?.length || 0} itens ·{" "}
                      {order.customer_name || "sem identificação"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusPill map={orderStatus} value={order.status} />
                    <span className="num text-sm font-medium">{brl(order.total_cents)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-xl border border-line-subtle bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-line-subtle px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-semibold">Chamados das mesas</h2>
            <span className="text-xs text-muted-foreground">{data?.calls?.length || 0} abertos</span>
          </div>
          {!data?.calls?.length ? (
            <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">Nenhum chamado agora.</p>
          ) : (
              <ul className="divide-y divide-line-subtle">
              {data.calls.map((call) => (
                <li key={call.id} className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <div>
                    <p className="text-sm font-medium">{call.table_label || "Mesa"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{callLabel[call.type]}</p>
                  </div>
                  <button
                    onClick={() => completeCall.mutate(call.id)}
                    className="min-h-9 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    atender
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-lg border border-line-subtle bg-surface-subtle px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-muted-foreground">
            Situação financeira dos pedidos de hoje:{" "}
            {["PENDING", "PARTIAL", "PAID"].map((status) => {
              const count = orders.filter((o) => o.payment_status === status).length;
              return `${paymentStatus[status].label} ${count}`;
            }).join(" · ")}
          </p>
          <Link to="/app/payments" className="text-[12px] text-primary hover:underline">
            receber pagamentos
          </Link>
        </div>
      </section>
    </div>
  );
}
