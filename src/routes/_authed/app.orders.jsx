import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { updateOperationalOrder } from "@/lib/server/workspace";
import { useServerFn } from "@tanstack/react-start";
import { useWorkspace } from "@/lib/workspace";
import { channelLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import OrderCard from "@/components/orders/OrderCard";

export const Route = createFileRoute("/_authed/app/orders")({
  component: OrdersPage,
  head: () => ({ meta: [{ title: "Pedidos · MesaOS" }] }),
});

const statusFilters = [
  { key: "active", label: "Em andamento", statuses: ["PENDING", "CONFIRMED", "PREPARING", "READY"] },
  { key: "PENDING", label: "Aguardando", statuses: ["PENDING"] },
  { key: "PREPARING", label: "Em produção", statuses: ["CONFIRMED", "PREPARING"] },
  { key: "READY", label: "Prontos", statuses: ["READY"] },
  { key: "done", label: "Concluídos", statuses: ["COMPLETED", "DELIVERED"] },
  { key: "CANCELLED", label: "Cancelados", statuses: ["CANCELLED"] },
];

function OrdersPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("active");
  const [channel, setChannel] = useState("all");

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["orders", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 20000,
    queryFn: async () => {
      const page = await mesaApi.entities.Order.filter(
        { establishment_id: establishmentId },
        { sort: "-created_date", limit: 80 },
      );
      return page.items;
    },
  });

  const updateStatus = useServerFn(updateOperationalOrder);
  const update = useMutation({
    mutationFn: ({ id, patch }) => updateStatus({ data: { id, status: patch.status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });

  const visible = useMemo(() => {
    const filter = statusFilters.find((f) => f.key === statusFilter);
    return orders.filter(
      (order) =>
        (!filter || filter.statuses.includes(order.status)) && (channel === "all" || order.channel === channel),
    );
  }, [orders, statusFilter, channel]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operação"
        title="Pedidos"
        description="Todos os canais entram aqui: salão, QR Menu, delivery e PDV. O status operacional é independente do financeiro."
      />

      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-card/70 p-2 shadow-sm">
        {statusFilters.map((f) => (
          <button
            key={f.key}
            onClick={() => setStatusFilter(f.key)}
            className={`rounded-full border px-3 py-1.5 text-[12px] transition-colors ${
              statusFilter === f.key ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-border" />
        <select
          value={channel}
          onChange={(event) => setChannel(event.target.value)}
          className="rounded-full border border-border bg-card px-3 py-1.5 text-[12px]"
        >
          <option value="all">Todos os canais</option>
          {Object.entries(channelLabel).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando pedidos…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center shadow-sm">
          <p className="text-[13px] text-muted-foreground">Nenhum pedido neste filtro.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              busy={update.isPending}
              onAdvance={(target, status) => update.mutate({ id: target.id, patch: { status } })}
              onCancel={(target) => update.mutate({ id: target.id, patch: { status: "CANCELLED" } })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
