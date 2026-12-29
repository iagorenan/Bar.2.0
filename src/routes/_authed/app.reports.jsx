import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl, channelLabel, methodLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/reports")({
  component: ReportsPage,
  head: () => ({ meta: [{ title: "Relatórios · MesaOS" }] }),
});

const ranges = [
  { key: 7, label: "7 dias" },
  { key: 30, label: "30 dias" },
  { key: 90, label: "90 dias" },
];

function ReportsPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const [days, setDays] = useState(7);

  const since = useMemo(() => new Date(Date.now() - days * 86400000).toISOString(), [days]);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["reports", establishmentId, days],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const [orders, payments] = await Promise.all([
        mesaApi.entities.Order.filter({ establishment_id: establishmentId, created_date: { $gte: since } }, { limit: 500 }),
        mesaApi.entities.Payment.filter({ establishment_id: establishmentId, paid_at: { $gte: since } }, { limit: 500 }),
      ]);
      return { orders: orders.items, payments: payments.items };
    },
  });

  const orders = data?.orders || [];
  const payments = (data?.payments || []).filter((payment) => payment.status === "PAID");
  const revenue = payments.reduce((sum, payment) => sum + Number(payment.amount_cents || 0), 0);
  const ticket = payments.length ? Math.round(revenue / payments.length) : 0;
  const cancelled = orders.filter((order) => order.status === "CANCELLED").length;

  const byChannel = useMemo(() => {
    const map = {};
    for (const order of orders) {
      if (order.status === "CANCELLED") continue;
      map[order.channel] = (map[order.channel] || 0) + Number(order.total_cents || 0);
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [orders]);

  const byMethod = useMemo(() => {
    const map = {};
    for (const payment of payments) {
      map[payment.method] = (map[payment.method] || 0) + Number(payment.amount_cents || 0);
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [payments]);

  const topProducts = useMemo(() => {
    const map = {};
    for (const order of orders) {
      if (order.status === "CANCELLED") continue;
      for (const item of order.items || []) {
        const entry = map[item.name] || { quantity: 0, total: 0 };
        entry.quantity += Number(item.quantity || 0);
        entry.total += Number(item.total_cents || 0);
        map[item.name] = entry;
      }
    }
    return Object.entries(map)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 8);
  }, [orders]);

  const maxChannel = byChannel[0]?.[1] || 1;

  if (isError) return <div><PageHeader eyebrow="Análise" title="Relatórios" description="Vendas, produtos e pagamentos no período selecionado." /><ErrorState title="Não foi possível carregar os relatórios." message={error?.message} onRetry={refetch} /></div>;
  if (isPending) return <div><PageHeader eyebrow="Análise" title="Relatórios" description="Vendas, produtos e pagamentos no período selecionado." /><LoadingState label="Calculando indicadores…" /></div>;

  return (
    <div>
      <PageHeader
        eyebrow="Análise"
        title="Relatórios"
        description="Receita confirmada, mix de canais, formas de pagamento e produtos que sustentam o caixa."
        action={
          <div className="flex rounded-full border border-border p-0.5">
            {ranges.map((range) => (
              <button
                key={range.key}
                onClick={() => setDays(range.key)}
                className={`rounded-full px-3 py-1 text-[11.5px] ${
                  days === range.key ? "bg-foreground text-background" : "text-muted-foreground"
                }`}
              >
                {range.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Receita confirmada" value={brl(revenue)} hint={`${payments.length} transações`} tone="primary" />
        <StatCard label="Pedidos" value={orders.length} hint={`${cancelled} cancelados`} />
        <StatCard label="Ticket médio" value={brl(ticket)} hint="por transação" />
        <StatCard
          label="Faturamento por pedido"
          value={brl(orders.filter((o) => o.status !== "CANCELLED").reduce((sum, o) => sum + Number(o.total_cents || 0), 0))}
          hint="todos os canais"
        />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-[13px] font-medium">Receita por canal</h2>
          {byChannel.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-muted-foreground">Sem pedidos no período.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {byChannel.map(([channel, value]) => (
                <li key={channel}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-foreground/80">{channelLabel[channel] || channel}</span>
                    <span className="num text-muted-foreground">{brl(value)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-secondary">
                    <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.round((value / maxChannel) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-[13px] font-medium">Formas de pagamento</h2>
          {byMethod.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-muted-foreground">Sem recebimentos no período.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/70">
              {byMethod.map(([method, value]) => (
                <li key={method} className="flex items-center justify-between py-2 text-[12px]">
                  <span className="text-foreground/80">{methodLabel[method] || method}</span>
                  <span className="num">{brl(value)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-[13px] font-medium">Produtos que mais faturaram</h2>
        </header>
        {topProducts.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-muted-foreground">Sem vendas no período.</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {topProducts.map(([name, entry]) => (
              <li key={name} className="flex items-center justify-between px-4 py-2.5 text-[12.5px]">
                <span>{name}</span>
                <span className="flex items-center gap-4 text-muted-foreground">
                  <span className="num">{entry.quantity} un.</span>
                  <span className="num text-foreground">{brl(entry.total)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-3 text-[10.5px] text-muted-foreground">
        Receita considera apenas pagamentos confirmados. Vendas no cartão são receita aprovada, não necessariamente
        líquida em conta — a conciliação depende da integração com o adquirente.
      </p>
    </div>
  );
}
