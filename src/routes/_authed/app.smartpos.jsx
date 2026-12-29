import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { requestSmartPosPayment } from "@/lib/server/workspace";
import { useWorkspace } from "@/lib/workspace";
import { brl, formatDateTime, methodLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authed/app/smartpos")({
  component: SmartPosPage,
  head: () => ({ meta: [{ title: "SmartPOS · MesaOS" }] }),
});

function SmartPosPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const sendPayment = useServerFn(requestSmartPosPayment);
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("credit");

  const query = useQuery({
    queryKey: ["smartpos-workspace", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 20000,
    queryFn: async () => {
      const [orders, tabs, payments, terminals] = await Promise.all([
        mesaApi.entities.Order.filter({ establishment_id: establishmentId }, { sort: "-created_date", limit: 100 }),
        mesaApi.entities.Tab.filter({ establishment_id: establishmentId, status: "open" }),
        mesaApi.entities.Payment.filter({ establishment_id: establishmentId }, { sort: "-created_date", limit: 20 }),
        mesaApi.entities.SmartPosTerminal.filter({ establishment_id: establishmentId }),
      ]);
      return { orders, tabs, payments, terminals };
    },
  });

  const charge = useMutation({
    mutationFn: async () => {
      const [kind, id] = target.split(":");
      if (!id) throw new Error("Selecione um pedido ou uma comanda.");
      const amountCents = Math.round(Number(String(amount).replace(",", ".")) * 100);
      if (!Number.isSafeInteger(amountCents) || amountCents < 1) throw new Error("Informe um valor válido.");
      return sendPayment({ data: { ...(kind === "tab" ? { tabId: id } : { orderId: id }), amountCents, method, idempotencyKey: crypto.randomUUID() } });
    },
    onSuccess: () => {
      toast.success("Cobrança enviada ao SmartPOS. Aguardando confirmação do terminal.");
      setAmount("");
      queryClient.invalidateQueries({ queryKey: ["smartpos-workspace", establishmentId] });
      queryClient.invalidateQueries({ queryKey: ["payments", establishmentId] });
    },
    onError: (error) => toast.error(error?.message || "Não foi possível enviar a cobrança."),
  });

  if (query.isError) return <div className="space-y-5"><PageHeader eyebrow="Operação" title="SmartPOS" description="Envie cobranças para o terminal ConnectTEF do estabelecimento." /><ErrorState message={query.error?.message} onRetry={query.refetch} /></div>;
  if (query.isPending) return <div className="space-y-5"><PageHeader eyebrow="Operação" title="SmartPOS" description="Envie cobranças para o terminal ConnectTEF do estabelecimento." /><LoadingState label="Carregando dados do terminal…" /></div>;

  const orders = (query.data.orders || []).filter((item) => item.status !== "CANCELLED").map((item) => ({ kind: "order", id: item.id, name: `Pedido ${item.code}`, due: Math.max(0, Number(item.total_cents || 0) - Number(item.paid_cents || 0)) }));
  const tabs = (query.data.tabs || []).map((item) => ({ kind: "tab", id: item.id, name: `Comanda ${item.code}${item.table_label ? ` · Mesa ${item.table_label}` : ""}`, due: Math.max(0, Number(item.subtotal_cents || 0) - Number(item.paid_cents || 0)) }));
  const outstanding = [...orders, ...tabs].filter((item) => item.due > 0);
  const selected = outstanding.find((item) => `${item.kind}:${item.id}` === target);
  const activeTerminal = (query.data.terminals || []).find((item) => item.status === "active");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Operação" title="SmartPOS" description="Envie cobranças de pedidos e comandas para o terminal ConnectTEF deste estabelecimento." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.8fr)]">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Nova cobrança</CardTitle><p className="text-sm text-muted-foreground">O terminal e a integração são definidos nas configurações deste estabelecimento.</p></CardHeader>
          <CardContent className="space-y-4">
            <div className={`rounded-xl border px-4 py-3 text-sm ${activeTerminal ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
              {activeTerminal ? `Terminal conectado · ${activeTerminal.serial_number || activeTerminal.external_id}` : "Terminal ConnectTEF ainda não configurado. Configure o SmartPOS nas integrações antes de enviar cobranças."}
            </div>
            <div className="space-y-1.5"><Label htmlFor="smartpos-target">Pedido ou comanda</Label>
              <Select value={target} onValueChange={(value) => { setTarget(value); const item = outstanding.find((row) => `${row.kind}:${row.id}` === value); setAmount(item ? (item.due / 100).toFixed(2) : ""); }}>
                <SelectTrigger id="smartpos-target"><SelectValue placeholder="Selecione um saldo em aberto" /></SelectTrigger>
                <SelectContent>{outstanding.map((item) => <SelectItem key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>{item.name} · {brl(item.due)}</SelectItem>)}</SelectContent>
              </Select>
              {outstanding.length === 0 && <p className="text-xs text-muted-foreground">Não há pedidos ou comandas com saldo para receber.</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="smartpos-amount">Valor (R$)</Label><Input id="smartpos-amount" inputMode="decimal" type="number" min="0.01" step="0.01" max={selected ? (selected.due / 100).toFixed(2) : undefined} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" /></div>
              <div className="space-y-1.5"><Label htmlFor="smartpos-method">Modalidade</Label><Select value={method} onValueChange={setMethod}><SelectTrigger id="smartpos-method"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="credit">Crédito</SelectItem><SelectItem value="debit">Débito</SelectItem></SelectContent></Select></div>
            </div>
            {selected && <p className="text-xs text-muted-foreground">Saldo máximo: {brl(selected.due)}.</p>}
            <Button className="w-full sm:w-auto" onClick={() => charge.mutate()} disabled={!activeTerminal || !selected || !amount || charge.isPending}>
              {charge.isPending ? "Enviando cobrança…" : `Enviar cobrança ${amount ? brl(Math.round(Number(String(amount).replace(",", ".")) * 100)) : "ao SmartPOS"}`}
            </Button>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Como funciona</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>Escolha um pedido ou uma comanda, informe o valor e a modalidade. O ConnectTEF solicita a operação no terminal cadastrado para esta unidade.</p>
            <p>A cobrança aparece como pendente até a confirmação do provedor. Evite reenviar enquanto ela estiver em processamento.</p>
            <p>Para configurar o terminal, acesse <a className="font-medium text-primary underline underline-offset-4" href="/app/settings/integrations">Configurações · Integrações</a>.</p>
          </CardContent>
        </Card>
      </div>
      <Card className="min-w-0 overflow-hidden">
        <CardHeader><CardTitle>Cobranças recentes</CardTitle></CardHeader>
        {!query.data.payments?.length ? <CardContent className="text-sm text-muted-foreground">Nenhuma cobrança registrada neste estabelecimento.</CardContent> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-y border-border text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Data</th><th className="px-4 py-3 font-medium">Referência</th><th className="px-4 py-3 font-medium">Modalidade</th><th className="px-4 py-3 font-medium">Situação</th><th className="px-4 py-3 text-right font-medium">Valor</th></tr></thead><tbody className="divide-y divide-border/70">{query.data.payments.map((payment) => <tr key={payment.id}><td className="px-4 py-3 text-muted-foreground">{formatDateTime(payment.created_date || payment.paid_at)}</td><td className="px-4 py-3">{payment.order_id ? "Pedido" : payment.tab_id ? "Comanda" : "—"}</td><td className="px-4 py-3">{methodLabel[payment.method] || payment.method}</td><td className="px-4 py-3">{payment.status}</td><td className="num px-4 py-3 text-right">{brl(payment.amount_cents)}</td></tr>)}</tbody></table></div>}
      </Card>
    </div>
  );
}
