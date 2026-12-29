import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl, toCents } from "@/lib/format";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { cancelFiscalDocument, enqueueFiscalDocument, listFiscalDocuments } from "@/lib/server/fiscal-gateway";

export const Route = createFileRoute("/_authed/app/fiscal")({ component: FiscalPage, head: () => ({ meta: [{ title: "Fiscal · MesaOS" }] }) });

function FiscalPage() {
  const queryClient = useQueryClient();
  const list = useServerFn(listFiscalDocuments);
  const enqueue = useServerFn(enqueueFiscalDocument);
  const cancel = useServerFn(cancelFiscalDocument);
  const [amount, setAmount] = useState("");
  const [documentType, setDocumentType] = useState("nfce");
  const { data: documents = [], isPending, isError, error, refetch } = useQuery({ queryKey: ["fiscal-documents"], queryFn: () => list({ data: {} }) });
  const create = useMutation({
    mutationFn: () => enqueue({ data: { documentType, amountCents: toCents(amount), idempotencyKey: crypto.randomUUID() } }),
    onSuccess: () => { toast.success("Documento enviado para a fila fiscal de homologação."); setAmount(""); queryClient.invalidateQueries({ queryKey: ["fiscal-documents"] }); },
    onError: (error) => toast.error(error.message || "Não foi possível enfileirar o documento."),
  });
  const requestCancel = useMutation({
    mutationFn: (documentId) => cancel({ data: { documentId, reason: "Cancelamento solicitado pelo operador" } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["fiscal-documents"] }),
    onError: (error) => toast.error(error.message || "Não foi possível solicitar o cancelamento."),
  });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Fiscal" title="Documentos fiscais" description="Envie documentos para a fila de homologação e acompanhe o status. A autorização na SEFAZ depende do serviço fiscal configurado." />
      <section className="grid min-w-0 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,160px)_minmax(0,180px)_auto] sm:items-end">
        <div><Label htmlFor="fiscal-type">Tipo</Label><select id="fiscal-type" className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={documentType} onChange={(event) => setDocumentType(event.target.value)}><option value="nfce">NFC-e</option><option value="nfe">NF-e</option><option value="nfse">NFS-e</option></select></div>
        <div><Label htmlFor="fiscal-amount">Valor (R$)</Label><Input id="fiscal-amount" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
        <Button onClick={() => create.mutate()} disabled={create.isPending || Number(amount) <= 0}>Enfileirar</Button>
      </section>
      {isError ? <ErrorState title="Não foi possível carregar os documentos fiscais." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando documentos fiscais…" /> : <section className="grid gap-3">{documents.map((document) => <article key={document.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-medium">{document.document_type.toUpperCase()} · {document.status}</p><p className="text-sm text-muted-foreground">{brl(document.amount_cents)}</p></div>{document.status !== "cancelled" && <Button className="w-full sm:w-auto" variant="outline" disabled={requestCancel.isPending} onClick={() => requestCancel.mutate(document.id)}>Solicitar cancelamento</Button>}</article>)}{documents.length === 0 && <div className="rounded-xl border border-dashed border-border bg-card/50"><EmptyState title="Nenhum documento fiscal enviado." description="Os documentos que entrarem na fila de homologação aparecerão aqui." /></div>}</section>}
    </div>
  );
}
