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
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { cancelIfoodDriverRequest, getIfoodShippingAvailability, getIfoodShippingTracking, requestIfoodDriver } from "@/lib/server/ifood";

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

  const { data, isLoading, isError, error, refetch, dataUpdatedAt } = useQuery({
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
  const checkDriver = useServerFn(getIfoodShippingAvailability);
  const askDriver = useServerFn(requestIfoodDriver);
  const cancelDriver = useServerFn(cancelIfoodDriverRequest);
  const trackDriver = useServerFn(getIfoodShippingTracking);
  const update = useMutation({
    mutationFn: ({ id, patch }) => updateStatus({ data: { id, status: patch.status } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["live-orders"] });
      queryClient.invalidateQueries({ queryKey: ["table-orders"] });
    },
    onError: (error) => toast.error(error?.message || "Não foi possível atualizar o pedido."),
  });

  const visible = useMemo(() => {
    const filter = channelFilters.find((item) => item.key === channel);
    return (data || []).filter((order) => !filter?.channels || filter.channels.includes(order.channel));
  }, [data, channel]);

  const requestDriver = async (order) => {
    try { const quote = await checkDriver({ data: { orderId: order.id } }); const gross = quote?.quote?.grossValue; const cost = Number.isFinite(Number(gross)) ? ` Custo estimado: R$ ${Number(gross).toFixed(2)}.` : ""; if (!window.confirm(`Solicitar entregador para ${order.code}?${cost} A alocação depende de confirmação do iFood.`)) return; await askDriver({ data: { orderId: order.id, quoteId: quote.id } }); toast.success("Solicitação enviada ao iFood; aguardando alocação."); queryClient.invalidateQueries({ queryKey: ["live-orders", establishmentId] }); }
    catch (error) { toast.error(error?.message || "Não foi possível solicitar o entregador."); }
  };
  const cancelDriverRequest = async (order) => { try { await cancelDriver({ data: { orderId: order.id } }); toast.success("Cancelamento enviado ao iFood."); queryClient.invalidateQueries({ queryKey: ["live-orders", establishmentId] }); } catch (error) { toast.error(error?.message || "Não foi possível cancelar a solicitação."); } };
  const showDriverTracking = async (order) => { try { const result = await trackDriver({ data: { orderId: order.id } }); const url = result?.trackingUrl || result?.url; const latitude = result?.location?.latitude ?? result?.latitude; const longitude = result?.location?.longitude ?? result?.longitude; if (url) window.open(url, "_blank", "noopener,noreferrer"); else if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) window.open(`https://www.google.com/maps?q=${latitude},${longitude}`, "_blank", "noopener,noreferrer"); else toast.info("Rastreamento consultado; aguarde novas atualizações do iFood."); } catch (error) { toast.error(error?.message || "Rastreamento indisponível."); } };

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

      {isError ? (
        <ErrorState title="Não foi possível carregar o monitor de pedidos." message={error?.message} onRetry={refetch} />
      ) : isLoading ? (
        <LoadingState label="Carregando pedidos da operação…" />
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
                        onRequestIfoodDriver={requestDriver}
                        onCancelIfoodDriver={cancelDriverRequest}
                        onIfoodTracking={showDriverTracking}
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
