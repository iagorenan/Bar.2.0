import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { updateOperationalOrder } from "@/lib/server/workspace";
import { useServerFn } from "@tanstack/react-start";
import { useWorkspace } from "@/lib/workspace";
import { formatTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import OrderCard from "@/components/orders/OrderCard";

export const Route = createFileRoute("/_authed/app/live-orders")({
  component: LiveOrdersPage,
  head: () => ({ meta: [{ title: "Monitor de produção · MesaOS" }] }),
});

const ACTIVE = ["PENDING", "CONFIRMED", "PREPARING", "READY"];

const columns = [
  { key: "queue", label: "Na fila", statuses: ["PENDING", "CONFIRMED"], hint: "aguardando aceite" },
  { key: "production", label: "Em produção", statuses: ["PREPARING"], hint: "na cozinha agora" },
  { key: "ready", label: "Prontos", statuses: ["READY"], hint: "aguardando saída ou entrega" },
];

const channelFilters = [
  { key: "digital", label: "QR Menu + Delivery", channels: ["QR_MENU", "DELIVERY"] },
  { key: "QR_MENU", label: "QR Menu", channels: ["QR_MENU"] },
  { key: "DELIVERY", label: "Delivery", channels: ["DELIVERY"] },
  { key: "all", label: "Todos os canais", channels: null },
];

function LiveOrdersPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [channel, setChannel] = useState("digital");

  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["live-orders", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 15000,
    queryFn: async () => {
      const page = await mesaApi.entities.Order.filter(
        { establishment_id: establishmentId, status: { $in: ACTIVE } },
        { sort: "created_date", limit: 60 },
      );
      return page.items;
    },
  });

  const updateStatus = useServerFn(updateOperationalOrder);
  const update = useMutation({
    mutationFn: ({ id, patch }) => updateStatus({ data: { id, status: patch.status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["live-orders"] }),
    onError: (error) => toast.error(error?.message || "Não foi possível atualizar o pedido."),
  });

  const visible = useMemo(() => {
    const filter = channelFilters.find((item) => item.key === channel);
    return (data || []).filter((order) => !filter?.channels || filter.channels.includes(order.channel));
  }, [data, channel]);

  return (
    <div>
      <PageHeader
        eyebrow="Operação"
        title="Monitor de produção"
        description="Pedidos que chegam pelo QR Code, delivery e salão em tempo real. Atualiza sozinho a cada 15 segundos."
        action={
          dataUpdatedAt ? (
            <span className="text-[11px] text-muted-foreground">
              atualizado às {formatTime(new Date(dataUpdatedAt).toISOString())}
            </span>
          ) : null
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {channelFilters.map((filter) => (
          <button
            key={filter.key}
            onClick={() => setChannel(filter.key)}
            className={`rounded-full border px-3 py-1.5 text-[12px] transition-colors ${
              channel === filter.key
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando pedidos…</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {columns.map((column) => {
            const orders = visible.filter((order) => column.statuses.includes(order.status));
            return (
              <section key={column.key} className="rounded-xl border border-border bg-secondary/40 p-3">
                <header className="mb-3 flex items-baseline justify-between px-1">
                  <div>
                    <h2 className="font-display text-[15px]">{column.label}</h2>
                    <p className="text-[10.5px] text-muted-foreground">{column.hint}</p>
                  </div>
                  <span className="num rounded-full bg-card px-2 py-0.5 text-[11px] text-muted-foreground">
                    {orders.length}
                  </span>
                </header>

                {orders.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-8 text-center text-[11.5px] text-muted-foreground">
                    Nada aqui.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        busy={update.isPending}
                        onAdvance={(target, status) => update.mutate({ id: target.id, patch: { status } })}
                        onCancel={(target) => {
                          if (confirm(`Cancelar o pedido ${target.code}?`))
                            update.mutate({ id: target.id, patch: { status: "CANCELLED" } });
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
