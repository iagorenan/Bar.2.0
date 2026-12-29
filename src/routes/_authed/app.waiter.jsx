import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl, callLabel, formatTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/waiter")({
  component: WaiterPage,
  head: () => ({ meta: [{ title: "Atendimento · MesaOS" }] }),
});

function WaiterPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["waiter", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 12000,
    queryFn: async () => {
      const [calls, tables, tabs] = await Promise.all([
        mesaApi.entities.ServiceCall.filter(
          { establishment_id: establishmentId, status: { $in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } },
          { sort: "created_date", limit: 30 },
        ),
        mesaApi.entities.DiningTable.filter({ establishment_id: establishmentId }, { sort: "label" }),
        mesaApi.entities.Tab.filter({ establishment_id: establishmentId, status: "open" }),
      ]);
      return { calls: calls.items, tables: tables.items, tabs };
    },
  });

  const updateCall = useMutation({
    mutationFn: ({ id, status }) => mesaApi.entities.ServiceCall.update(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["waiter"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const tabFor = (tableId) => (data?.tabs || []).find((tab) => tab.table_id === tableId);

  if (isError) return <div><PageHeader eyebrow="Salão" title="Atendimento" description="Chamados do QR Menu chegam aqui em tempo real. Use no celular durante o serviço." /><ErrorState title="Não foi possível carregar os chamados e mesas." message={error?.message} onRetry={refetch} /></div>;
  if (isPending) return <div><PageHeader eyebrow="Salão" title="Atendimento" description="Chamados do QR Menu chegam aqui em tempo real. Use no celular durante o serviço." /><LoadingState label="Carregando salão e chamados…" /></div>;

  return (
    <div>
      <PageHeader
        eyebrow="Salão"
        title="Atendimento"
        description="Chamados do QR Menu chegam aqui em tempo real. Use no celular durante o serviço."
      />

      <section className="rounded-xl border border-border bg-card">
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[13px] font-medium">Chamados abertos</h2>
          <span className="text-[11px] text-muted-foreground">{(data?.calls || []).length}</span>
        </header>
        {(data?.calls || []).length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">Nenhum chamado agora. Tudo em ordem.</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {data.calls.map((call) => (
              <li key={call.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium">{call.table_label || "Mesa"}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {callLabel[call.type]} · {formatTime(call.created_date)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {call.status === "OPEN" && (
                    <button
                      onClick={() => updateCall.mutate({ id: call.id, status: "ACKNOWLEDGED" })}
                      className="rounded-full border border-border px-3 py-1 text-[11px]"
                    >
                      assumir
                    </button>
                  )}
                  <button
                    onClick={() => updateCall.mutate({ id: call.id, status: "COMPLETED" })}
                    className="rounded-full bg-foreground px-3 py-1 text-[11px] text-background"
                  >
                    concluir
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[13px] font-medium">Mesas</h2>
          <Link to="/app/pos" className="text-[11.5px] text-primary hover:underline">
            abrir PDV
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {(data?.tables || []).map((table) => {
            const tab = tabFor(table.id);
            const due = tab ? Math.max(0, Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0)) : 0;
            return (
              <div
                key={table.id}
                className={`rounded-xl border p-3 ${tab ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-medium">Mesa {table.label}</p>
                  <span className="text-[10px] text-muted-foreground">{table.seats} lug.</span>
                </div>
                <p className="num mt-1 text-[12px] text-muted-foreground">{tab ? `${brl(due)} em aberto` : "livre"}</p>
                <Link
                  to="/app/pos"
                  search={{ table: table.id }}
                  className="mt-2 inline-flex rounded-full border border-border px-2.5 py-1 text-[10.5px] hover:bg-secondary"
                >
                  lançar pedido
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
