import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useWorkspace } from "@/lib/workspace";
import { brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mesaApi } from "@/lib/client";
import { openCashSession, closeCashSession } from "@/lib/server/workspace";

export const Route = createFileRoute("/_authed/app/cash")({
  component: CashPage,
  head: () => ({ meta: [{ title: "Fluxo de Caixa · MesaOS" }] }),
});

function CashPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const [cashSessionId, setCashSessionId] = useState(null);
  const [cashAmount, setCashAmount] = useState(0);
  const [cashNotes, setCashNotes] = useState("");

  const { data: sessions } = useQuery({
    queryKey: ["cash-sessions", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const result = await mesaApi.cash.list({ establishment_id: establishmentId });
      return result.items || [];
    },
  });

  const { data: currentSession } = useQuery({
    queryKey: ["current-cash-session", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const result = await mesaApi.cash.currentSession({ establishment_id: establishmentId });
      return result;
    },
  });

  const startSession = useMutation({
    mutationFn: ({ notes }) =>
      openCashSession({ data: { establishment_id: establishmentId, notes } }),
    onSuccess: (data) => {
      setCashSessionId(data.id);
      toast.success("Sessão de caixa iniciada.");
    },
    onError: (error) => toast.error(error?.message || "Não foi possível iniciar a sessão."),
  });

  const closeSession = useMutation({
    mutationFn: ({ amount, notes }) =>
      closeCashSession({ data: { sessionId: cashSessionId, closingCents: Number(amount), notes } }),
    onSuccess: () => {
      setCashSessionId(null);
      toast.success("Sessão de caixa fechada.");
    },
    onError: (error) => toast.error(error?.message || "Não foi possível fechar a sessão."),
  });

  const handleStartSession = () => {
    startSession.mutate({ notes: cashNotes });
  };

  const handleCloseSession = () => {
    closeSession.mutate({ amount: cashAmount, notes: cashNotes });
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        eyebrow="Operação"
        title="Fluxo de Caixa"
        description="Controle de caixa e fechamento de sessões."
      />

      <div className="flex-1 overflow-auto p-4 lg:p-6 space-y-6">
        {!cashSessionId ? (
          <Card>
            <CardHeader>
              <CardTitle>Iniciar Sessão de Caixa</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Observações</Label>
                <Input value={cashNotes} onChange={(e) => setCashNotes(e.target.value)} placeholder="Ex: Caixa aberto para PDV" />
              </div>
              <Button className="w-full rounded-full" onClick={handleStartSession} disabled={startSession.isPending}>
                {startSession.isPending ? "Iniciando..." : "Iniciar Sessão"}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Sessão Aberta — #{cashSessionId}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Valor do Caixa</Label>
                <Input
                  type="number"
                  value={cashAmount}
                  onChange={(e) => setCashAmount(Number(e.target.value))}
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label>Observações</Label>
                <Input value={cashNotes} onChange={(e) => setCashNotes(e.target.value)} placeholder="Ex: Caixa fechado conforme PDV" />
              </div>
              <Button className="w-full rounded-full" onClick={handleCloseSession} disabled={closeSession.isPending}>
                {closeSession.isPending ? "Fechando..." : "Fechar Sessão"}
              </Button>
            </CardContent>
          </Card>
        )}

        {sessions && sessions.length > 0 && (
          <div>
            <h3 className="font-medium mb-3">Sessões Anteriores</h3>
            <div className="space-y-2">
              {sessions.map((session) => (
                <div key={session.id} className="flex justify-between text-sm">
                  <span>{session.opened_at} — {brl(session.opening_amount)}</span>
                  <span className="text-muted-foreground">{session.closed_at ? "Fechada" : "Aberta"}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}