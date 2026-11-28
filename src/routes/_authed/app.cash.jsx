import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { openCashSession, closeCashSession } from "@/lib/server/workspace";
import { brl, centsToInput, formatDateTime, methodLabel, toCents } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authed/app/cash")({
  component: CashPage,
  head: () => ({ meta: [{ title: "Caixa · MesaOS" }] }),
});

function CashPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const openSession = useServerFn(openCashSession);
  const closeSession = useServerFn(closeCashSession);
  const [opening, setOpening] = useState("100,00");
  const [closing, setClosing] = useState("");
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["cash", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 20000,
    queryFn: async () => {
      const sessions = await mesaApi.entities.CashSession.filter(
        { establishment_id: establishmentId },
        { sort: "-opened_at", limit: 20 },
      );
      const current = sessions.items.find((s) => s.status === "open") || null;
      const payments = current
        ? await mesaApi.entities.Payment.filter({ cash_session_id: current.id }, { sort: "-paid_at", limit: 100 })
        : [];
      return { sessions: sessions.items, current, payments };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["cash"] });
  const current = data?.current;

  const handleOpen = async () => {
    setBusy(true);
    try {
      await openSession({ data: { openingCents: toCents(opening) } });
      toast.success("Caixa aberto.");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível abrir o caixa.");
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async () => {
    if (!current) return;
    setBusy(true);
    try {
      const result = await closeSession({ data: { sessionId: current.id, closingCents: toCents(closing) } });
      toast.success(
        result.difference === 0
          ? "Caixa fechado sem diferença."
          : `Caixa fechado com diferença de ${brl(result.difference)}.`,
      );
      setClosing("");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível fechar o caixa.");
    } finally {
      setBusy(false);
    }
  };

  const byMethod = (data?.payments || []).reduce((acc, payment) => {
    acc[payment.method] = (acc[payment.method] || 0) + Number(payment.amount_cents || 0);
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        eyebrow="Financeiro operacional"
        title="Caixa"
        description="Abertura, recebimentos por modalidade e conferência de fechamento. Vendas em cartão não significam dinheiro liquidado na conta."
      />

      {current ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Fundo de troco" value={brl(current.opening_cents)} hint={`aberto por ${current.opened_by || "—"}`} />
            <StatCard label="Vendas no caixa" value={brl(current.sales_cents)} hint={`${(data?.payments || []).length} transações`} tone="primary" />
            <StatCard label="Dinheiro" value={brl(current.cash_sales_cents)} hint="esperado na gaveta" />
            <StatCard
              label="Esperado para conferência"
              value={brl(Number(current.opening_cents || 0) + Number(current.cash_sales_cents || 0))}
              hint={`aberto em ${formatDateTime(current.opened_at)}`}
            />
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <section className="rounded-xl border border-border bg-card">
              <header className="border-b border-border px-4 py-3">
                <h2 className="text-[13px] font-medium">Recebimentos desta sessão</h2>
              </header>
              {(data?.payments || []).length === 0 ? (
                <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">Nenhum recebimento ainda.</p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {data.payments.map((payment) => (
                    <li key={payment.id} className="flex items-center justify-between px-4 py-2.5">
                      <div>
                        <p className="text-[12.5px]">{methodLabel[payment.method] || payment.method}</p>
                        <p className="text-[10.5px] text-muted-foreground">{formatDateTime(payment.paid_at)}</p>
                      </div>
                      <span className="num text-[12.5px]">{brl(payment.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="h-fit rounded-xl border border-border bg-card p-4">
              <h2 className="text-[13px] font-medium">Fechar caixa</h2>
              <div className="mt-3 space-y-2 text-[12px]">
                {Object.entries(byMethod).map(([method, value]) => (
                  <div key={method} className="flex justify-between text-muted-foreground">
                    <span>{methodLabel[method] || method}</span>
                    <span className="num">{brl(value)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-1.5">
                <Label>Valor conferido em dinheiro</Label>
                <Input value={closing} onChange={(event) => setClosing(event.target.value)} placeholder={centsToInput(current.cash_sales_cents)} inputMode="decimal" />
              </div>
              <Button className="mt-3 w-full rounded-full" disabled={busy} onClick={handleClose}>
                {busy ? "Fechando…" : "Fechar caixa"}
              </Button>
            </section>
          </div>
        </>
      ) : (
        <div className="max-w-sm rounded-xl border border-border bg-card p-5">
          <h2 className="text-[15px] font-medium">Abrir caixa</h2>
          <p className="mt-1 text-[12px] text-muted-foreground">Informe o fundo de troco para começar o dia.</p>
          <div className="mt-3 space-y-1.5">
            <Label>Fundo de troco</Label>
            <Input value={opening} onChange={(event) => setOpening(event.target.value)} inputMode="decimal" />
          </div>
          <Button className="mt-3 w-full rounded-full" disabled={busy} onClick={handleOpen}>
            {busy ? "Abrindo…" : "Abrir caixa"}
          </Button>
        </div>
      )}

      <section className="mt-5 rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-[13px] font-medium">Histórico de caixas</h2>
        </header>
        {(data?.sessions || []).filter((s) => s.status === "closed").length === 0 ? (
          <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Nenhum caixa fechado ainda.</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {data.sessions
              .filter((session) => session.status === "closed")
              .map((session) => {
                const difference = Number(session.closing_cents || 0) - Number(session.expected_cents || 0);
                return (
                  <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="text-[12.5px] font-medium">{formatDateTime(session.opened_at)}</p>
                      <p className="text-[10.5px] text-muted-foreground">
                        vendas {brl(session.sales_cents)} · dinheiro {brl(session.cash_sales_cents)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="num text-[12.5px]">{brl(session.closing_cents)}</p>
                      <p className={`text-[10.5px] ${difference === 0 ? "text-muted-foreground" : "text-destructive"}`}>
                        {difference === 0 ? "sem diferença" : `diferença ${brl(difference)}`}
                      </p>
                    </div>
                  </li>
                );
              })}
          </ul>
        )}
      </section>
    </div>
  );
}