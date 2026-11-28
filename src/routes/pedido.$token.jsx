import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Bike, Check, Clock3, Store } from "lucide-react";
import { getOrderByToken } from "@/lib/server/channels";
import { brl } from "@/lib/format";

export const Route = createFileRoute("/pedido/$token")({
  component: TrackOrderPage,
  head: () => ({ meta: [{ title: "Acompanhar pedido · MesaOS" }] }),
});

const stages = [
  ["PENDING", "Pedido recebido"],
  ["CONFIRMED", "Confirmado pela loja"],
  ["PREPARING", "Em preparo"],
  ["READY", "Pronto"],
  ["DELIVERED", "Entregue"],
  ["COMPLETED", "Concluído"],
];

function TrackOrderPage() {
  const { token } = Route.useParams();
  const fetchOrder = useServerFn(getOrderByToken);
  const { data, isPending, error } = useQuery({
    queryKey: ["public-order", token],
    queryFn: () => fetchOrder({ data: { token } }),
    refetchInterval: 15000,
  });

  if (isPending) return <main className="grid min-h-screen place-items-center text-sm text-muted-foreground">Carregando pedido…</main>;
  if (error || !data) return <main className="grid min-h-screen place-items-center px-6 text-center"><div><h1 className="font-display text-2xl">Pedido não encontrado</h1><p className="mt-2 text-sm text-muted-foreground">Confira o link enviado pela loja.</p></div></main>;

  const currentStage = stages.findIndex(([status]) => status === data.status);
  const canceled = data.status === "CANCELLED";

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs text-muted-foreground">{data.establishmentName}</p><h1 className="mt-1 font-display text-2xl">Pedido {data.code}</h1></div>
          {data.deliveryType === "delivery" ? <Bike className="h-6 w-6 text-primary" /> : <Store className="h-6 w-6 text-primary" />}
        </div>
        {canceled ? (
          <p className="mt-5 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">Este pedido foi cancelado. Entre em contato com a loja para mais informações.</p>
        ) : (
          <ol className="mt-6 space-y-3">
            {stages.map(([status, label], index) => {
              const reached = currentStage >= 0 && index <= currentStage;
              return <li key={status} className={`flex items-center gap-3 text-sm ${reached ? "text-foreground" : "text-muted-foreground"}`}><span className={`grid h-7 w-7 place-items-center rounded-full ${reached ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{reached ? <Check className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span>{label}</li>;
            })}
          </ol>
        )}
        <section className="mt-6 border-t border-border pt-4">
          <h2 className="text-sm font-medium">Resumo</h2>
          <ul className="mt-2 space-y-2 text-xs">
            {data.items.map((item, index) => <li key={`${item.product_id || item.name}-${index}`} className="flex justify-between gap-3"><span>{item.quantity}× {item.name}</span><span className="num">{brl(item.total_cents)}</span></li>)}
          </ul>
          <div className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-muted-foreground"><p className="flex justify-between"><span>Subtotal</span><span className="num">{brl(data.subtotalCents)}</span></p><p className="flex justify-between"><span>Entrega</span><span className="num">{brl(data.deliveryFeeCents)}</span></p><p className="flex justify-between text-sm font-medium text-foreground"><span>Total</span><span className="num">{brl(data.totalCents)}</span></p></div>
        </section>
        <p className="mt-5 text-xs text-muted-foreground">{data.deliveryType === "delivery" ? `Entrega em ${data.address}` : "Retirada no balcão"}</p>
        {data.establishmentPhone && <a className="mt-3 inline-flex text-xs text-primary underline" href={`tel:${data.establishmentPhone}`}>Falar com a loja</a>}
      </div>
    </main>
  );
}
