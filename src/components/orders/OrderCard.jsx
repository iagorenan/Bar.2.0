import { brl, channelLabel, formatTime, orderStatus, paymentStatus, sectorLabel } from "@/lib/format";
import StatusPill from "@/components/common/StatusPill";

const nextStep = {
  PENDING: { label: "Aceitar", to: "CONFIRMED" },
  CONFIRMED: { label: "Iniciar produção", to: "PREPARING" },
  PREPARING: { label: "Marcar pronto", to: "READY" },
};

export default function OrderCard({ order, onAdvance, onCancel, onRequestIfoodDriver, onCancelIfoodDriver, onIfoodTracking, busy }) {
  const step = nextStep[order.status];
  const finishLabel = order.delivery_type === "delivery" ? "Saiu para entrega" : "Concluir";
  const canRequestIfoodDriver = order.external_provider === "ifood" && order.delivery_type === "delivery" && /MERCHANT|STORE|RESTAURANT|OWN/i.test(order.external_delivery_by || "");
  const shippingActive = ["REQUESTED", "ASSIGNED", "CANCELLATION_REQUESTED"].includes(order.ifood_shipping_status);

  return (
    <article className="flex flex-col rounded-xl border border-border bg-card">
      <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium">
            {order.code} <span className="text-muted-foreground">· {channelLabel[order.channel]}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {formatTime(order.created_date)}
            {order.table_label ? ` · ${order.table_label}` : ""}
            {order.customer_name ? ` · ${order.customer_name}` : ""}
            {order.delivery_type === "delivery" ? " · entrega" : order.delivery_type === "pickup" ? " · retirada" : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusPill map={orderStatus} value={order.status} />
          <StatusPill map={paymentStatus} value={order.payment_status} />
          {order.ifood_shipping_status && <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] text-muted-foreground">{({ QUOTED: "cotado", REQUESTED: "entregador solicitado", CANCELLATION_REQUESTED: "cancelamento solicitado", ASSIGNED: "entregador confirmado", FAILED: "falha ao alocar", CANCELLED: "entrega cancelada" })[order.ifood_shipping_status] || order.ifood_shipping_status}</span>}
        </div>
      </header>

      {order.delivery_address && <p className="mx-4 mt-3 rounded-lg bg-muted/60 px-3 py-2 text-[11px] text-foreground/80"><span className="font-medium">Endereço de entrega:</span> {order.delivery_address}</p>}

      <ul className="flex-1 divide-y divide-border/60 px-4">
        {(order.items || []).map((item, index) => (
          <li key={`${item.product_id}-${index}`} className="py-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[12.5px]">
                <span className="num text-muted-foreground">{item.quantity}×</span> {item.name}
              </p>
              <span className="num text-[12px] text-muted-foreground">{brl(item.total_cents)}</span>
            </div>
            {item.addons?.length > 0 && (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                + {item.addons.map((a) => a.name).join(", ")}
              </p>
            )}
            {item.notes && <p className="mt-0.5 text-[11px] italic text-muted-foreground">“{item.notes}”</p>}
            {item.sector && order.status !== "COMPLETED" && (
              <p className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground/70">
                {sectorLabel[item.sector] || item.sector}
              </p>
            )}
          </li>
        ))}
      </ul>

      {order.notes && (
        <p className="mx-4 mb-2 rounded-lg bg-secondary px-3 py-2 text-[11.5px] text-foreground/70">{order.notes}</p>
      )}

      <footer className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
        <div>
          <p className="num text-[13.5px] font-medium">{brl(order.total_cents)}</p>
          {order.delivery_fee_cents > 0 && (
            <p className="text-[10px] text-muted-foreground">inclui {brl(order.delivery_fee_cents)} de entrega</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {canRequestIfoodDriver && order.status === "READY" && !shippingActive && onRequestIfoodDriver && <button onClick={() => onRequestIfoodDriver(order)} disabled={busy} className="rounded-full border border-border px-3 py-1.5 text-[11px] disabled:opacity-60">Solicitar entregador</button>}
          {canRequestIfoodDriver && order.ifood_shipping_status === "REQUESTED" && onCancelIfoodDriver && <button onClick={() => onCancelIfoodDriver(order)} disabled={busy} className="rounded-full border border-border px-3 py-1.5 text-[11px] disabled:opacity-60">Cancelar solicitação</button>}
          {canRequestIfoodDriver && order.ifood_shipping_status === "ASSIGNED" && onIfoodTracking && <button onClick={() => onIfoodTracking(order)} disabled={busy} className="rounded-full border border-border px-3 py-1.5 text-[11px] disabled:opacity-60">Rastrear entregador</button>}
          {order.ifood_pending_action === "CANCEL_REQUESTED" && <span className="px-2 py-1 text-[10px] text-amber-700">Cancelamento aguardando iFood</span>}
          {!["COMPLETED", "CANCELLED", "DELIVERED"].includes(order.status) && order.ifood_pending_action !== "CANCEL_REQUESTED" && (
            <button
              onClick={() => onCancel(order)}
              disabled={busy}
              className="rounded-full px-2.5 py-1 text-[11px] text-muted-foreground hover:text-destructive"
            >
              cancelar
            </button>
          )}
          {step && (
            <button
              onClick={() => onAdvance(order, step.to)}
              disabled={busy}
              className="rounded-full bg-foreground px-3 py-1.5 text-[11.5px] text-background disabled:opacity-60"
            >
              {step.label}
            </button>
          )}
          {order.status === "READY" && !shippingActive && (
            <button
              onClick={() => onAdvance(order, order.delivery_type === "delivery" ? "DELIVERED" : "COMPLETED")}
              disabled={busy}
              className="rounded-full bg-primary px-3 py-1.5 text-[11.5px] text-primary-foreground disabled:opacity-60"
            >
              {finishLabel}
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}
