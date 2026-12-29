import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useWorkspace } from "@/lib/workspace";
import { brl, formatDateTime, toCents } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mesaApi } from "@/lib/client";
import { openCashSession, closeCashSession } from "@/lib/server/workspace";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/cash")({
  component: CashPage,
  head: () => ({ meta: [{ title: "Fluxo de Caixa · MesaOS" }] }),
});

function CashPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [openingAmount, setOpeningAmount] = useState("");
  const [closingAmount, setClosingAmount] = useState("");
  const [cashNotes, setCashNotes] = useState("");

  const { data: sessions = [], isPending, isError, error, refetch } = useQuery({
    queryKey: ["cash-sessions", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: () => mesaApi.entities.CashSession.filter({ establishment_id: establishmentId }, { sort: "-opened_at", limit: 100 }),
  });
  const currentSession = sessions.find((session) => session.status === "open") || null;
  const expectedCents = currentSession
    ? Number(currentSession.opening_cents || 0) + Number(currentSession.cash_sales_cents || 0)
    : 0;

  const startSession = useMutation({
    mutationFn: ({ openingCents, notes }) =>
      openCashSession({ data: { openingCents, notes } }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ["cash-sessions", establishmentId] });
      await queryClient.invalidateQueries({ queryKey: ["current-cash-session", establishmentId] });
      setCashNotes("");
      toast.success(data.alreadyOpen ? "Já existe uma sessão de caixa aberta." : "Sessão de caixa iniciada.");
    },
    onError: (error) => toast.error(error?.message || "Não foi possível iniciar a sessão."),
  });

  const closeSession = useMutation({
    mutationFn: ({ sessionId, amount, notes }) =>
      closeCashSession({ data: { sessionId, closingCents: amount, notes } }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["cash-sessions", establishmentId] });
      await queryClient.invalidateQueries({ queryKey: ["current-cash-session", establishmentId] });
      setClosingAmount("");
      setCashNotes("");
      if (result.difference === 0) toast.success("Caixa fechado sem diferença.");
      else toast.success(`Caixa fechado. Diferença: ${brl(result.difference)}.`);
    },
    onError: (error) => toast.error(error?.message || "Não foi possível fechar a sessão."),
  });

  const handleStartSession = () => {
    startSession.mutate({ openingCents: toCents(openingAmount), notes: cashNotes });
  };

  const handleCloseSession = () => {
    if (!currentSession) return;
    closeSession.mutate({ sessionId: currentSession.id, amount: toCents(closingAmount), notes: cashNotes });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operação"
        title="Fluxo de Caixa"
        description="Controle de caixa e fechamento de sessões."
      />

      {isError ? <ErrorState title="Não foi possível carregar as sessões de caixa." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando sessões de caixa…" /> : <>
        {currentSession ? (
          <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
            <Card className="min-w-0 overflow-hidden">
              <CardHeader className="border-b border-border/70 bg-muted/20">
                <p className="text-xs font-medium text-primary">Sessão em andamento</p>
                <CardTitle className="break-all text-lg">Caixa aberto</CardTitle>
                <p className="text-xs text-muted-foreground">Desde {formatDateTime(currentSession.opened_at)} · {currentSession.opened_by || "operador não informado"}</p>
              </CardHeader>
              <CardContent className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
                <div className="rounded-xl bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Abertura</p><p className="num mt-1 text-lg font-semibold">{brl(currentSession.opening_cents)}</p></div>
                <div className="rounded-xl bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Vendas em dinheiro</p><p className="num mt-1 text-lg font-semibold">{brl(currentSession.cash_sales_cents)}</p></div>
                <div className="rounded-xl bg-primary/5 p-3"><p className="text-xs text-muted-foreground">Saldo esperado</p><p className="num mt-1 text-lg font-semibold text-primary">{brl(expectedCents)}</p></div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Fechar caixa</CardTitle><p className="text-xs text-muted-foreground">Informe o valor contado em dinheiro.</p></CardHeader>
              <CardContent className="space-y-3">
                <div><Label htmlFor="closing-amount">Valor contado (R$)</Label><Input id="closing-amount" type="number" min="0" step="0.01" inputMode="decimal" value={closingAmount} onChange={(event) => setClosingAmount(event.target.value)} placeholder={(expectedCents / 100).toFixed(2)} required /></div>
                <div><Label htmlFor="closing-notes">Observação do fechamento</Label><Input id="closing-notes" value={cashNotes} onChange={(event) => setCashNotes(event.target.value)} placeholder="Anotações da conferência" maxLength={240} /></div>
                <p className="text-xs text-muted-foreground">Esperado: <strong className="num text-foreground">{brl(expectedCents)}</strong></p>
                <Button className="w-full" onClick={handleCloseSession} disabled={closeSession.isPending || closingAmount === ""}>
                  {closeSession.isPending ? "Fechando…" : "Conferir e fechar caixa"}
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card className="mx-auto w-full max-w-2xl">
            <CardHeader><p className="text-xs font-medium text-primary">Abertura de turno</p><CardTitle>Iniciar sessão de caixa</CardTitle><p className="text-sm text-muted-foreground">Registre o fundo inicial antes de começar a operação.</p></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
              <div><Label htmlFor="opening-amount">Fundo inicial (R$)</Label><Input id="opening-amount" type="number" min="0" step="0.01" inputMode="decimal" value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} placeholder="0.00" /></div>
              <div><Label htmlFor="opening-notes">Observação</Label><Input id="opening-notes" value={cashNotes} onChange={(event) => setCashNotes(event.target.value)} placeholder="Ex.: fundo conferido pelo gerente" /></div>
              <Button className="sm:col-span-2" onClick={handleStartSession} disabled={startSession.isPending}>
                {startSession.isPending ? "Iniciando…" : "Iniciar caixa"}
              </Button>
            </CardContent>
          </Card>
        )}

        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border/70 px-4 py-3 sm:px-5"><CardTitle className="text-base">Histórico de sessões</CardTitle><p className="text-xs text-muted-foreground">Aberturas, fechamentos e conferência do caixa.</p></CardHeader>
          {sessions.length === 0 ? <CardContent className="py-9 text-center text-sm text-muted-foreground">Ainda não há sessões registradas neste estabelecimento.</CardContent> : <div className="divide-y divide-border/70">
            {sessions.map((session) => <div key={session.id} className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-center sm:px-5">
              <div className="min-w-0"><p className="font-medium">{formatDateTime(session.opened_at)}</p><p className="truncate text-xs text-muted-foreground">{session.opened_by || "Operador não informado"}</p>{session.opening_notes && <p className="mt-1 break-words text-xs text-muted-foreground">Abertura: {session.opening_notes}</p>}{session.closing_notes && <p className="break-words text-xs text-muted-foreground">Fechamento: {session.closing_notes}</p>}</div>
              <p className="text-xs text-muted-foreground">Abertura: <span className="num text-foreground">{brl(session.opening_cents)}</span></p>
              <p className="text-xs text-muted-foreground">Fechamento: <span className="num text-foreground">{session.closed_at ? brl(session.closing_cents) : "—"}</span></p>
              <span className={`w-fit rounded-full px-2.5 py-1 text-[11px] font-medium ${session.status === "open" ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{session.status === "open" ? "Aberto" : "Fechado"}</span>
            </div>)}
          </div>}
        </Card>
      </>}
    </div>
  );
}
