import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, RefreshCw, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { regenerateDiningTableQr } from "@/lib/server/workspace";
import { useServerFn } from "@tanstack/react-start";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/qr-menu")({
  component: QrMenuPage,
  head: () => ({ meta: [{ title: "QR Menu · MesaOS" }] }),
});

function QrMenuPage() {
  const { establishment, refresh } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const regenerateQr = useServerFn(regenerateDiningTableQr);

  const { data: rawTables = [], isPending, isError, error, refetch } = useQuery({
    queryKey: ["tables", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const page = await mesaApi.entities.DiningTable.filter({ establishment_id: establishmentId }, { sort: "label" });
      return Array.isArray(page?.items) ? page.items : Array.isArray(page) ? page : [];
    },
  });
  const tables = Array.isArray(rawTables) ? rawTables : Array.isArray(rawTables?.items) ? rawTables.items : [];

  const refreshTables = () => {
    queryClient.invalidateQueries({ queryKey: ["tables"] });
    refresh();
  };

  const regenerate = async (table) => {
    if (!confirm(`Gerar um novo QR Code para a mesa ${table.label}? O anterior deixa de funcionar.`)) return;
    setBusy(true);
    try {
      await regenerateQr({ data: { tableId: table.id } });
      await refreshTables();
      toast.success("Novo token gerado.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível renovar o QR Code.");
    } finally {
      setBusy(false);
    }
  };

  const link = (table) => `${window.location.origin}/menu/${table.qr_token}`;

  return (
    <div>
      <PageHeader
        eyebrow="Canal digital"
        title="QR Menu"
        description="O cliente escaneia o código da mesa, vê o cardápio e pede sem instalar nada. O pedido entra na comanda e a cozinha recebe."
        action={
          <div className="flex flex-wrap justify-end gap-2">
             {tables.length > 0 && <Button variant="outline" className="rounded-full" onClick={() => window.print()} aria-label="Imprimir QR Codes das mesas"><Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir QR Codes</Button>}
          </div>
        }
      />

      <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] text-emerald-800">
        Canal ativo. O cardápio público mostra apenas produtos marcados como disponíveis no QR Menu.
      </div>
      <section className="mb-4 flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between print-hide">
        <div>
          <h2 className="text-sm font-medium">Imprimir QR Codes das mesas</h2>
          <p className="mt-1 text-xs text-muted-foreground">Imprima uma folha com o QR Code de cada mesa para colocar no salão.</p>
        </div>
        <Button className="shrink-0 rounded-full" disabled={!tables.length} onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" />
          {tables.length ? `Imprimir ${tables.length} QR Code${tables.length === 1 ? "" : "s"}` : "Cadastre uma mesa primeiro"}
        </Button>
      </section>
      {isError ? <ErrorState title="Não foi possível carregar as mesas e QR Codes." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando mesas e QR Codes…" /> : tables.length === 0 ? <div className="rounded-xl border border-dashed border-border bg-card/50"><EmptyState title="Nenhuma mesa cadastrada." description="Cadastre mesas e comandas para gerar os QR Codes do salão." /></div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 print-qr-grid">
        {tables.map((table) => (
          <div key={table.id} className="rounded-xl border border-border bg-card p-4 print-qr-card">
            <div className="flex items-center justify-between print-table-label">
              <p className="font-display text-lg">Mesa {table.label}</p>
              <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground print-hide">
                {table.qr_revoked ? "revogado" : "ativo"}
              </span>
            </div>
            <div className="mt-3 flex justify-center rounded-lg bg-white p-3 print-qr-code">
              <QRCodeSVG value={link(table)} size={170} level="M" includeMargin />
            </div>
            <p className="mt-2 break-all text-center text-[10px] text-muted-foreground print-qr-link">{link(table)}</p>
            <div className="mt-3 flex flex-wrap gap-1.5 print-hide">
              <a
                href={link(table)}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-border px-2.5 py-1 text-[10.5px]"
              >
                abrir
              </a>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(link(table));
                  toast.success("Link copiado.");
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10.5px]"
              >
                <Copy className="h-3 w-3" /> copiar
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10.5px]"
              >
                <Printer className="h-3 w-3" /> imprimir
              </button>
              <button
                disabled={busy}
                onClick={() => regenerate(table)}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10.5px]"
              >
                <RefreshCw className="h-3 w-3" /> novo token
              </button>
            </div>
          </div>
        ))}
      </div>}

      <section className="mt-5 rounded-xl border border-border bg-card p-4">
        <h2 className="text-[13px] font-medium">Como o cliente usa</h2>
        <ol className="mt-2 space-y-1.5 text-[12px] text-muted-foreground">
          <li>1. Escaneia o QR Code da mesa e cai direto no cardápio.</li>
          <li>2. Monta o pedido com adicionais e observações.</li>
          <li>3. Acompanha o status e pode pedir mais itens na mesma comanda.</li>
          <li>4. Chama o garçom, pede a conta e vê o total consumido.</li>
        </ol>
        <p className="mt-3 text-[10.5px] text-muted-foreground">
          Cada mesa tem seu próprio token: um QR não abre a comanda de outra mesa. Tokens podem ser revogados a qualquer
          momento.
        </p>
      </section>

    </div>
  );
}
