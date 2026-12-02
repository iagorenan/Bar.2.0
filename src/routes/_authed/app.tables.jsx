import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, Plus, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { createDiningTable, deleteDiningTable, switchTable } from "@/lib/server/workspace";
import { brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authed/app/tables")({
  component: TablesPage,
  head: () => ({ meta: [{ title: "Mesas e comandas · MesaOS" }] }),
});

const statusTone = {
  free: "border-border bg-card",
  occupied: "border-primary/40 bg-primary/5",
  reserved: "border-sky-200 bg-sky-50",
};

function TablesPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const organizationId = establishment?.organization_id;
  const queryClient = useQueryClient();
  const setTableStatus = useServerFn(switchTable);
  const createTableServer = useServerFn(createDiningTable);
  const deleteTableServer = useServerFn(deleteDiningTable);

  const [creating, setCreating] = useState(false);
  const [newTable, setNewTable] = useState({ label: "", seats: 4 });
  const [active, setActive] = useState(null);

  const { data } = useQuery({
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

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tables"] });

  const createTable = useMutation({
    mutationFn: () => createTableServer({ data: { label: newTable.label, seats: Number(newTable.seats) || 4 } }),
    onSuccess: () => {
      toast.success("Mesa criada. O QR Code já está pronto.");
      setCreating(false);
      setNewTable({ label: "", seats: 4 });
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível criar a mesa."),
  });

  const removeTable = useMutation({
    mutationFn: (id) => deleteTableServer({ data: { tableId: id } }),
    onSuccess: () => {
      setActive(null);
      refresh();
    },
  });

  const free = useMutation({
    mutationFn: (id) => setTableStatus({ data: { tableId: id, action: "free" } }),
    onSuccess: () => {
      toast.success("Mesa liberada.");
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível liberar a mesa."),
  });

  const tabs = data?.tabs || [];
  const tabFor = (tableId) => tabs.find((tab) => tab.table_id === tableId);
  const qrUrl = (table) => `${window.location.origin}/menu/${table.qr_token}`;

  return (
    <div>
      <PageHeader
        eyebrow="Salão"
        title="Mesas e comandas"
        description="Cada mesa tem seu QR Code. O cliente pede pelo celular e o consumo entra na mesma comanda do garçom."
        action={
          <Button className="rounded-full" onClick={() => setCreating(true)}>
            <Plus className="mr-1 h-4 w-4" /> Nova mesa
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {(data?.tables || []).map((table) => {
          const tab = tabFor(table.id);
          return (
            <button
              key={table.id}
              onClick={() => setActive(table)}
              className={`rounded-2xl border p-4 text-left shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md ${statusTone[table.status] || statusTone.free}`}
            >
              <div className="flex items-center justify-between">
                <p className="font-display text-lg">Mesa {table.label}</p>
                <QrCode className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {table.seats} lugares ·{" "}
                {table.status === "free" ? "livre" : table.status === "reserved" ? "reservada" : "ocupada"}
              </p>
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
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Nova mesa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Identificação</Label>
              <Input value={newTable.label} onChange={(e) => setNewTable({ ...newTable, label: e.target.value })} placeholder="07" />
            </div>
            <div className="space-y-1.5">
              <Label>Lugares</Label>
              <Input
                type="number"
                value={newTable.seats}
                onChange={(e) => setNewTable({ ...newTable, seats: e.target.value })}
                min={1}
                max={40}
              />
            </div>
            <Button className="w-full rounded-full" disabled={createTable.isPending || !newTable.label} onClick={() => createTable.mutate()}>
              Criar mesa com QR Code
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(active)} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Mesa {active?.label}</DialogTitle>
          </DialogHeader>
          {active && (
            <div className="space-y-4">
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
                </div>
              ) : (
                <p className="text-[12.5px] text-muted-foreground">
                  A comanda é aberta automaticamente no primeiro pedido do cliente ou no PDV.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="rounded-full" onClick={() => free.mutate(active.id)}>
                  Liberar mesa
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
    </div>
  );
}
