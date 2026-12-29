import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { updateOperationalOrder } from "@/lib/server/workspace";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useWorkspace } from "@/lib/workspace";
import { channelLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import OrderCard from "@/components/orders/OrderCard";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { cancelIfoodDriverRequest, getIfoodCancellationReasons, getIfoodShippingAvailability, getIfoodShippingTracking, requestIfoodDriver, requestIfoodOrderCancellation } from "@/lib/server/ifood";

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
  const [cancelDialog, setCancelDialog] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const { data: orders = [], isLoading, isError, error, refetch } = useQuery({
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
  const checkDriver = useServerFn(getIfoodShippingAvailability);
  const askDriver = useServerFn(requestIfoodDriver);
  const cancelDriver = useServerFn(cancelIfoodDriverRequest);
  const trackDriver = useServerFn(getIfoodShippingTracking);
  const loadCancellationReasons = useServerFn(getIfoodCancellationReasons);
  const requestCancellation = useServerFn(requestIfoodOrderCancellation);
  const update = useMutation({
    mutationFn: ({ id, patch }) => updateStatus({ data: { id, status: patch.status } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["table-orders"] });
    },
  });

  const visible = useMemo(() => {
    const filter = statusFilters.find((f) => f.key === statusFilter);
    return orders.filter(
      (order) =>
        (!filter || filter.statuses.includes(order.status)) && (channel === "all" || order.channel === channel),
    );
  }, [orders, statusFilter, channel]);

  const requestDriver = async (order) => {
    try { const quote = await checkDriver({ data: { orderId: order.id } }); const gross = quote?.quote?.grossValue; const cost = Number.isFinite(Number(gross)) ? ` Custo estimado: R$ ${Number(gross).toFixed(2)}.` : ""; if (!window.confirm(`Solicitar entregador para ${order.code}?${cost} A alocação depende de confirmação do iFood.`)) return; await askDriver({ data: { orderId: order.id, quoteId: quote.id } }); toast.success("Solicitação enviada ao iFood; aguardando alocação."); queryClient.invalidateQueries({ queryKey: ["orders"] }); }
    catch (error) { toast.error(error?.message || "Não foi possível solicitar o entregador."); }
  };
  const cancelDriverRequest = async (order) => { try { await cancelDriver({ data: { orderId: order.id } }); toast.success("Cancelamento enviado ao iFood."); queryClient.invalidateQueries({ queryKey: ["orders"] }); } catch (error) { toast.error(error?.message || "Não foi possível cancelar a solicitação."); } };
  const showDriverTracking = async (order) => { try { const data = await trackDriver({ data: { orderId: order.id } }); const url = data?.trackingUrl || data?.url; const latitude = data?.location?.latitude ?? data?.latitude; const longitude = data?.location?.longitude ?? data?.longitude; if (url) window.open(url, "_blank", "noopener,noreferrer"); else if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) window.open(`https://www.google.com/maps?q=${latitude},${longitude}`, "_blank", "noopener,noreferrer"); else toast.info("Rastreamento consultado; aguarde novas atualizações do iFood."); } catch (error) { toast.error(error?.message || "Rastreamento indisponível."); } };
  const beginCancel = async (order) => {
    if (order.external_provider !== "ifood") return update.mutate({ id: order.id, patch: { status: "CANCELLED" } });
    setCancelBusy(true);
    try {
      const reasons = await loadCancellationReasons({ data: { orderId: order.id } });
      if (!reasons.length) return toast.error("O iFood não retornou motivos de cancelamento válidos.");
      setCancelDialog({ order, reasons, reason: "" });
    } catch (error) { toast.error(error?.message || "Não foi possível consultar os motivos do iFood."); }
    finally { setCancelBusy(false); }
  };
  const submitIfoodCancellation = async () => {
    if (!cancelDialog) return;
    setCancelBusy(true);
    try {
      await requestCancellation({ data: { orderId: cancelDialog.order.id, reason: cancelDialog.reason } });
      setCancelDialog(null);
      toast.success("Solicitação enviada ao iFood. O pedido só será cancelado após a confirmação da plataforma.");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    } catch (error) { toast.error(error?.message || "Não foi possível solicitar o cancelamento."); }
    finally { setCancelBusy(false); }
  };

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

      {cancelDialog && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCancelDialog(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="ifood-cancel-title" className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-xl">
          <h2 id="ifood-cancel-title" className="text-lg font-semibold">Solicitar cancelamento ao iFood</h2>
          <p className="mt-1 text-sm text-muted-foreground">Pedido {cancelDialog.order.code}. O cancelamento é assíncrono e depende de aprovação do iFood.</p>
          <label htmlFor="ifood-cancel-reason" className="mt-4 block text-sm font-medium">Motivo</label>
          <select id="ifood-cancel-reason" value={cancelDialog.reason} onChange={(event) => setCancelDialog((current) => ({ ...current, reason: event.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm">
            <option value="" disabled>Selecione um motivo válido</option>
            {cancelDialog.reasons.map((reason) => <option key={reason.code} value={reason.code}>{reason.code} · {reason.description}</option>)}
          </select>
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={cancelBusy} onClick={() => setCancelDialog(null)} className="rounded-full border border-border px-4 py-2 text-sm">Voltar</button><button type="button" disabled={cancelBusy || !cancelDialog.reason} onClick={submitIfoodCancellation} className="rounded-full bg-destructive px-4 py-2 text-sm text-destructive-foreground disabled:opacity-60">{cancelBusy ? "Enviando…" : "Solicitar cancelamento"}</button></div>
        </section>
      </div>}

      {isError ? (
        <ErrorState title="Não foi possível carregar os pedidos." message={error?.message} onRetry={refetch} />
      ) : isLoading ? (
        <LoadingState label="Carregando pedidos…" />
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
              busy={update.isPending || cancelBusy}
              onAdvance={(target, status) => update.mutate({ id: target.id, patch: { status } })}
              onCancel={beginCancel}
              onRequestIfoodDriver={requestDriver}
              onCancelIfoodDriver={cancelDriverRequest}
              onIfoodTracking={showDriverTracking}
            />
          ))}
        </div>
      )}
    </div>
  );
}
