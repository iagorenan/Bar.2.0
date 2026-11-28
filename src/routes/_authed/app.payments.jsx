import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl, formatDateTime, methodLabel, paymentStatus, channelLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";
import ReceivePaymentDialog from "@/components/payments/ReceivePaymentDialog";

export const Route = createFileRoute("/_authed/app/payments")({
  component: PaymentsPage,
  head: () => ({ meta: [{ title: "Pagamentos · MesaOS" }] }),
});

const paymentTone = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
};

function PaymentsPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [target, setTarget] = useState(null);

  const { data } = useQuery({
    queryKey: ["payments", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 20000,
    queryFn: async () => {
      const [tabs, orders, payments] = await Promise.all([
        mesaApi.entities.Tab.filter({ establishment_id: establishmentId, status: "open" }),
        mesaApi.entities.Order.filter({ establishment_id: establishmentId }, { sort: "-created_date", limit: 60 }),
        mesaApi.entities.Payment.filter({ establishment_id: establishmentId }, { sort: "-paid_at", limit: 40 }),
      ]);
      return { tabs, orders: orders.items, payments };
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["payments"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["tables"] });
  };

  const openTabs = (data?.tabs || []).filter(
    (tab) => Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0) > 0,
  );
  const unpaidOrders = (data?.orders || []).filter(
    (order) => !["PAID", "REFUNDED"].includes(order.payment_status) && !order.tab_id && order.status !== "CANCELLED",
  );

  return (
    <div>
      <PageHeader
        eyebrow="Financeiro operacional"
        title="Pagamentos"
        description="Saldo das comandas e dos pedidos. Cada recebimento gera uma transação própria, com operador, modalidade e vínculo com o caixa."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Comandas abertas</h2>
            <span className="text-[11px] text-muted-foreground">{openTabs.length}</span>
          </header>
          {openTabs.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Nenhum saldo devedor no salão.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {openTabs.map((tab) => {
                const due = Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0);
                return (
                  <li key={tab.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-[13px] font-medium">{tab.table_label ? `Mesa ${tab.table_label}` : tab.code}</p>
                      <p className="text-[11px] text-muted-foreground">
                        consumo {brl(tab.subtotal_cents)} · pago {brl(tab.paid_cents)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="num text-[13px] text-primary">{brl(due)}</span>
                      <button
                        onClick={() =>
                          setTarget({ type: "tab", id: tab.id, label: tab.table_label ? `mesa ${tab.table_label}` : tab.code, dueCents: due })
                        }
                        className="rounded-full border border-border px-3 py-1 text-[11px] hover:bg-secondary"
                      >
                        receber
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Pedidos com saldo</h2>
            <span className="text-[11px] text-muted-foreground">{unpaidOrders.length}</span>
          </header>
          {unpaidOrders.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Todos os pedidos estão quitados.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {unpaidOrders.slice(0, 12).map((order) => {
                const due = Number(order.total_cents || 0) - Number(order.paid_cents || 0);
                return (
                  <li key={order.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-[13px] font-medium">
                        {order.code} · {channelLabel[order.channel]}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {order.customer_name || "sem identificação"} · {order.delivery_type === "delivery" ? "entrega" : "retirada"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill map={paymentStatus} value={order.payment_status} />
                      <span className="num text-[13px]">{brl(due)}</span>
                      <button
                        onClick={() => setTarget({ type: "order", id: order.id, label: `pedido ${order.code}`, dueCents: due })}
                        className="rounded-full border border-border px-3 py-1 text-[11px] hover:bg-secondary"
                      >
                        receber
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-border bg-card">
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[13px] font-medium">Recebimentos recentes</h2>
          <span className="text-[11px] text-muted-foreground">{(data?.payments || []).length} transações</span>
        </header>
        {(data?.payments || []).length === 0 ? (
          <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Nenhum recebimento registrado ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th className="px-4 py-2 font-normal">Quando</th>
                  <th className="px-4 py-2 font-normal">Modalidade</th>
                  <th className="px-4 py-2 font-normal">Operador</th>
                  <th className="px-4 py-2 font-normal">Situação</th>
                  <th className="px-4 py-2 text-right font-normal">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.payments.map((payment) => (
                  <tr key={payment.id} className="text-[12.5px]">
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(payment.paid_at || payment.created_date)}</td>
                    <td className="px-4 py-2.5">{methodLabel[payment.method] || payment.method}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{payment.received_by || "—"}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill map={{ PAID: { label: "Confirmado", tone: paymentTone.PAID }, PENDING: { label: "Pendente", tone: paymentTone.PENDING } }} value={payment.status} />
                    </td>
                    <td className="num px-4 py-2.5 text-right">{brl(payment.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ReceivePaymentDialog target={target} onClose={() => setTarget(null)} onDone={refresh} />
    </div>
  );
}