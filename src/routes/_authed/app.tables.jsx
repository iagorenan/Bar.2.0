import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Copy, Pencil, Plus, Printer, QrCode, UsersRound } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { createDiningTable, deleteDiningTable, listEstablishmentWaiters, switchTable, updateDiningTable } from "@/lib/server/workspace";
import { brl, formatTime, orderStatus } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import StatusPill from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authed/app/tables")({
  component: TablesPage,
  head: () => ({ meta: [{ title: "Mesas e comandas · MesaOS" }] }),
});

const statusTone = {
  free: "border-border/80 bg-card hover:border-emerald-400/60 hover:bg-emerald-50/30 hover:shadow-emerald-900/5",
  occupied: "border-primary/35 bg-primary/[0.07] hover:border-primary/60 hover:bg-primary/10 hover:shadow-primary/10",
  reserved: "border-sky-200 bg-sky-50/60 hover:border-sky-300 hover:bg-sky-50 hover:shadow-sky-900/5",
};

const statusLabel = { free: "Livre", occupied: "Ocupada", reserved: "Reservada" };
const statusDot = { free: "bg-emerald-500", occupied: "bg-primary", reserved: "bg-sky-500" };

function TablesPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const organizationId = establishment?.organization_id;
  const queryClient = useQueryClient();
  const setTableStatus = useServerFn(switchTable);
  const createTableServer = useServerFn(createDiningTable);
  const updateTableServer = useServerFn(updateDiningTable);
  const deleteTableServer = useServerFn(deleteDiningTable);
  const listWaitersServer = useServerFn(listEstablishmentWaiters);

  const [creating, setCreating] = useState(false);
  const [newTable, setNewTable] = useState({ label: "", seats: 4, waiterId: "" });
  const [active, setActive] = useState(null);
  const [editingTable, setEditingTable] = useState(false);
  const [tableDraft, setTableDraft] = useState({ label: "", seats: 4, waiterId: "" });
  const waitersQuery = useQuery({
    queryKey: ["establishment-waiters", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: () => listWaitersServer({ data: {} }),
  });

  const tablesQuery = useQuery({
    queryKey: ["tables", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 20000,
    queryFn: async () => {
      const [tables, tabs] = await Promise.all([
        mesaApi.entities.DiningTable.filter({ establishment_id: establishmentId }, { sort: "label" }),
        mesaApi.entities.Tab.filter({ establishment_id: establishmentId, status: "open" }),
      ]);
      return { tables, tabs };
    },
  });
  const waiters = waitersQuery.data || [];
  const data = tablesQuery.data;
  const tabs = data?.tabs || [];
  const tabFor = (tableId) => tabs.find((tab) => tab.table_id === tableId);
  const activeTab = active ? tabFor(active.id) : null;
  const tabOrdersQuery = useQuery({
    queryKey: ["table-orders", establishmentId, activeTab?.id],
    enabled: Boolean(establishmentId && activeTab?.id),
    refetchInterval: activeTab?.id ? 5000 : false,
    queryFn: async () => {
      const page = await mesaApi.entities.Order.filter(
        { establishment_id: establishmentId, tab_id: activeTab.id },
        { sort: "-created_date", limit: 50 },
      );
      return page.items;
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tables"] });

  const createTable = useMutation({
     mutationFn: () => createTableServer({ data: { label: newTable.label, seats: Number(newTable.seats) || 4, waiterId: newTable.waiterId } }),
    onSuccess: () => {
      toast.success("Mesa criada. O QR Code já está pronto.");
      setCreating(false);
       setNewTable({ label: "", seats: 4, waiterId: "" });
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível criar a mesa."),
  });

  const updateTable = useMutation({
    mutationFn: () => updateTableServer({ data: { tableId: active.id, label: tableDraft.label, seats: Number(tableDraft.seats), waiterId: tableDraft.waiterId } }),
    onSuccess: (table) => {
      setActive(table);
      setTableDraft({ label: table.label, seats: table.seats, waiterId: table.waiter_id || "" });
      setEditingTable(false);
      toast.success("Mesa atualizada. O QR Code foi mantido.");
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível atualizar a mesa."),
  });

  const removeTable = useMutation({
    mutationFn: (id) => deleteTableServer({ data: { tableId: id } }),
    onSuccess: () => {
      setActive(null);
      refresh();
    },
  });

  const free = useMutation({
    mutationFn: ({ id, empty }) => setTableStatus({ data: { tableId: id, action: empty ? "close_empty" : "free" } }),
    onSuccess: () => {
      toast.success("Mesa liberada.");
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível liberar a mesa."),
  });

  const qrUrl = (table) => `${window.location.origin}/menu/${table.qr_token}`;
  const tableSummary = (data?.tables || []).reduce((summary, table) => ({ ...summary, [table.status]: (summary[table.status] || 0) + 1 }), { free: 0, occupied: 0, reserved: 0 });

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Operação do salão"
        title="Mesas e comandas"
        description="Acompanhe a ocupação em tempo real, o garçom responsável e o QR Code de cada mesa."
        action={
          <div className="flex flex-wrap gap-2">
            {(data?.tables || []).length > 0 && <Link to="/app/qr-menu" className="inline-flex h-11 items-center rounded-xl border border-input bg-background px-4 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"><Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir QR Codes</Link>}
            <Button className="h-11 rounded-xl px-5 shadow-sm shadow-primary/20" onClick={() => setCreating(true)}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Nova mesa
            </Button>
          </div>
        }
      />
      {tablesQuery.isError && <ErrorState title="Não foi possível carregar as mesas." message={tablesQuery.error?.message} onRetry={tablesQuery.refetch} />}
      {tablesQuery.isPending && <LoadingState label="Carregando mesas e comandas…" />}
      {!tablesQuery.isPending && !tablesQuery.isError && waitersQuery.isError && <ErrorState title="Não foi possível carregar a lista de garçons." message={waitersQuery.error?.message} onRetry={waitersQuery.refetch} />}
      {!tablesQuery.isPending && !tablesQuery.isError && (
      <>
      <section aria-label="Resumo das mesas" className="grid gap-3 sm:grid-cols-3">
        {Object.entries(tableSummary).map(([status, count]) => (
          <div key={status} className={`rounded-2xl border px-4 py-3.5 shadow-sm ${status === "occupied" ? "border-primary/25 bg-primary/[0.035]" : "border-border/70 bg-card"}`}>
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><span className={`h-2.5 w-2.5 rounded-full ${statusDot[status]}`} aria-hidden="true" />{statusLabel[status]}</div>
            <p className={`num mt-2 font-display text-3xl font-semibold tracking-tight ${status === "occupied" ? "text-primary" : "text-foreground"}`}>{count}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {(data?.tables || []).map((table) => {
          const tab = tabFor(table.id);
          return (
            <button
              key={table.id}
              onClick={() => {
                setActive(table);
                setTableDraft({ label: table.label || "", seats: table.seats || 4, waiterId: table.waiter_id || "" });
                setEditingTable(false);
              }}
              className={`rounded-2xl border p-4 text-left shadow-sm transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring ${statusTone[table.status] || statusTone.free}`}
            >
               <div className="flex items-start justify-between gap-3">
                 <div className="min-w-0"><p className="font-display text-lg">Mesa {table.label}</p><p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground"><UsersRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{table.waiter_name || "Sem garçom"}</p></div>
                 <QrCode className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
               </div>
               <div className="mt-4 flex items-center justify-between text-[11px] text-muted-foreground">
                 <span>{table.seats} lugares</span>
                 <span className="inline-flex items-center gap-1.5 font-medium"><span className={`h-1.5 w-1.5 rounded-full ${statusDot[table.status] || statusDot.free}`} aria-hidden="true" />{statusLabel[table.status] || "Livre"}</span>
               </div>
              {tab ? (
                <p className="num mt-3 text-[13px] text-primary">
                  {brl(Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0))} em aberto
                </p>
              ) : (
                <p className="mt-3 text-[12px] text-muted-foreground">sem comanda</p>
              )}
            </button>
          );
        })}
      </div>

      {(data?.tables || []).length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center text-[13px] text-muted-foreground shadow-sm">
          Nenhuma mesa cadastrada ainda.
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
         <DialogContent className="max-w-md overflow-hidden rounded-2xl p-0">
           <div className="border-b border-border/70 bg-secondary/40 px-6 py-5">
             <DialogHeader>
               <DialogTitle className="font-display text-xl">Nova mesa</DialogTitle>
               <p className="mt-1 text-sm text-muted-foreground">Defina o responsável pelo atendimento antes de publicar o QR Code.</p>
             </DialogHeader>
           </div>
           <div className="space-y-4 px-6 py-5">
            <div className="space-y-1.5">
              <Label>Identificação</Label>
              <Input value={newTable.label} onChange={(e) => setNewTable({ ...newTable, label: e.target.value })} placeholder="07" />
            </div>
             <div className="space-y-1.5">
               <Label htmlFor="table-seats">Lugares</Label>
               <Input
                 type="number"
                 id="table-seats"
                 value={newTable.seats}
                 onChange={(e) => setNewTable({ ...newTable, seats: e.target.value })}
                 min={1}
                 max={40}
               />
             </div>
             <div className="space-y-1.5">
               <Label htmlFor="table-waiter">Garçom responsável</Label>
               <select id="table-waiter" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newTable.waiterId} onChange={(e) => setNewTable({ ...newTable, waiterId: e.target.value })}>
                 <option value="">Selecione um garçom</option>
                 {waiters.map((waiter) => <option key={waiter.id} value={waiter.id}>{waiter.name}</option>)}
               </select>
             </div>
             <Button className="w-full rounded-full" disabled={createTable.isPending || !newTable.label || !newTable.waiterId} onClick={() => createTable.mutate()}>
              Criar mesa com QR Code
            </Button>
          </div>
        </DialogContent>
      </Dialog>

        <Dialog open={Boolean(active)} onOpenChange={(open) => { if (!open) { setActive(null); setEditingTable(false); } }}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between gap-3">
              <DialogTitle className="font-display text-xl">Mesa {active?.label}</DialogTitle>
              {!editingTable && <Button type="button" size="sm" variant="outline" onClick={() => setEditingTable(true)}><Pencil className="mr-1.5 h-3.5 w-3.5" />Editar informações</Button>}
            </div>
          </DialogHeader>
          {active && (
            <div className="space-y-4">
              {editingTable && <form className="space-y-3 rounded-xl border border-border bg-card p-3" onSubmit={(event) => { event.preventDefault(); updateTable.mutate(); }}>
                <div className="space-y-1.5"><Label htmlFor="edit-table-label">Identificação da mesa</Label><Input id="edit-table-label" value={tableDraft.label} onChange={(event) => setTableDraft({ ...tableDraft, label: event.target.value })} maxLength={40} required /></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="edit-table-seats">Lugares</Label><Input id="edit-table-seats" type="number" min={1} max={100} value={tableDraft.seats} onChange={(event) => setTableDraft({ ...tableDraft, seats: event.target.value })} required /></div>
                  <div className="space-y-1.5"><Label htmlFor="edit-table-waiter">Garçom responsável</Label><select id="edit-table-waiter" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={tableDraft.waiterId} onChange={(event) => setTableDraft({ ...tableDraft, waiterId: event.target.value })}><option value="">Sem garçom</option>{waiters.map((waiter) => <option key={waiter.id} value={waiter.id}>{waiter.name}</option>)}</select></div>
                </div>
                <p className="text-xs text-muted-foreground">O QR Code e o link atual da mesa serão mantidos.</p>
                <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => { setTableDraft({ label: active.label, seats: active.seats, waiterId: active.waiter_id || "" }); setEditingTable(false); }}>Cancelar</Button><Button type="submit" disabled={updateTable.isPending || !tableDraft.label.trim() || Number(tableDraft.seats) < 1 || Number(tableDraft.seats) > 100}>{updateTable.isPending ? "Salvando…" : "Salvar alterações"}</Button></div>
              </form>}
              <div className="rounded-xl border border-border bg-secondary/40 p-3">
                <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">QR Code da mesa</p>
                <div className="mt-3 flex justify-center rounded-xl border border-border bg-white p-4">
                  <QRCodeSVG value={qrUrl(active)} size={180} level="M" includeMargin />
                </div>
                <p className="mt-3 break-all text-[11px] text-foreground/75">{qrUrl(active)}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(qrUrl(active));
                      toast.success("Link copiado.");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[11px]"
                  >
                    <Copy className="h-3 w-3" /> copiar link
                  </button>
                  <a
                    href={qrUrl(active)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-border px-3 py-1 text-[11px]"
                  >
                    abrir cardápio
                  </a>
                </div>
              </div>

              {tabFor(active.id) ? (
                <div className="rounded-xl border border-border p-3">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    Comanda {tabFor(active.id).code}
                  </p>
                  <p className="num mt-1 text-[13px]">
                    Consumo {brl(tabFor(active.id).subtotal_cents)} · pago {brl(tabFor(active.id).paid_cents)}
                  </p>
                  <p className="num mt-0.5 text-[13px] text-primary">
                    saldo {brl(Number(tabFor(active.id).subtotal_cents || 0) - Number(tabFor(active.id).paid_cents || 0))}
                  </p>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Para fechar a mesa, registre o pagamento em Pagamentos.
                  </p>
                  <div className="mt-4 border-t border-border pt-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold">Pedidos desta comanda</h3>
                      <span className="text-[10px] text-muted-foreground">atualiza automaticamente</span>
                    </div>
                    {tabOrdersQuery.isPending ? (
                      <p className="py-3 text-center text-xs text-muted-foreground">Carregando pedidos…</p>
                    ) : tabOrdersQuery.isError ? (
                      <button type="button" onClick={() => tabOrdersQuery.refetch()} className="w-full rounded-lg bg-destructive/5 px-3 py-3 text-xs text-destructive">Não foi possível carregar os pedidos. Tentar novamente</button>
                    ) : tabOrdersQuery.data?.length ? (
                      <ul className="space-y-2">
                        {tabOrdersQuery.data.map((order) => (
                          <li key={order.id} className="rounded-lg border border-border/70 bg-background px-3 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="text-xs font-semibold">{order.code}</span>
                                <span className="text-[10px] text-muted-foreground">{formatTime(order.created_date)}</span>
                              </div>
                              <StatusPill map={orderStatus} value={order.status} />
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-[11px] text-muted-foreground">
                              {(order.items || []).map((item) => `${item.quantity || 1}× ${item.name}`).join(" · ") || "Sem itens"}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="rounded-lg bg-muted/40 px-3 py-4 text-center text-xs text-muted-foreground">Nenhum pedido nesta comanda ainda.</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-[12.5px] text-muted-foreground">
                  A comanda é aberta automaticamente no primeiro pedido do cliente ou no PDV.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                 <Button variant="outline" className="rounded-full" onClick={() => {
                   const tab = tabFor(active.id);
                   const balance = tab ? Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0) : 0;
                   if (tab && balance > 0) {
                     toast.error("Registre o pagamento do saldo antes de liberar a mesa.");
                     return;
                   }
                   if (tab && !confirm("A comanda está sem consumo. Deseja fechá-la e liberar a mesa?")) return;
                   free.mutate({ id: active.id, empty: Boolean(tab) });
                 }}>
                   {tabFor(active.id) ? "Fechar comanda sem consumo" : "Liberar mesa"}
                 </Button>
                <Button
                  variant="ghost"
                  className="rounded-full text-destructive"
                  onClick={() => {
                    if (confirm(`Excluir a mesa ${active.label}?`)) removeTable.mutate(active.id);
                  }}
                >
                  Excluir mesa
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  );
}
