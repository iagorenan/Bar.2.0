import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowUpRight, ArrowDownRight, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authed/app/smartpos")({
  component: SmartPosPage,
  head: () => ({ meta: [{ title: "SmartPOS · MesaOS" }] }),
});

function SmartPosPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const [terminalId, setTerminalId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("pix");

  const { data: terminals } = useQuery({
    queryKey: ["smartpos-terminals", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const result = await mesaApi.entities.SmartPosTerminal.filter({ establishment_id: establishmentId });
      return result.items || [];
    },
  });

  const { data: payments } = useQuery({
    queryKey: ["smartpos-payments", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const result = await mesaApi.payments.list({ establishment_id: establishmentId });
      return result.items || [];
    },
  });

  const sendPayment = useMutation({
    mutationFn: ({ terminalId, amount, method }) =>
      mesaApi.payments.sendToSmartPos({ data: { terminalId, amount, method } }),
    onSuccess: () => {
      toast.success("Pagamento enviado para o SmartPOS.");
      setPaymentAmount(0);
    },
    onError: (error) => toast.error(error?.message || "Não foi possível enviar o pagamento."),
  });

  const registerPayment = useMutation({
    mutationFn: ({ amount, method }) =>
      mesaApi.payments.register({ data: { establishment_id: establishmentId, amount, method } }),
    onSuccess: () => {
      toast.success("Pagamento registrado.");
      setPaymentAmount(0);
    },
    onError: (error) => toast.error(error?.message || "Não foi possível registrar o pagamento."),
  });

  const handleSendToSmartPos = () => {
    sendPayment.mutate({ terminalId, amount: Number(paymentAmount), method: paymentMethod });
  };

  const handleRegisterPayment = () => {
    registerPayment.mutate({ amount: Number(paymentAmount), method: paymentMethod });
  };

  return (
    <div className="flex h-full flex-col space-y-2">
      <PageHeader
        eyebrow="Operação"
        title="SmartPOS"
        description="Integração com terminal Android para pagamentos e recebimentos."
      />

      <div className="flex-1 space-y-6 overflow-auto p-4 lg:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Enviar Pagamento para SmartPOS</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Terminal</Label>
              <Select value={terminalId} onValueChange={setTerminalId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um terminal" />
                </SelectTrigger>
                <SelectContent>
                  {terminals?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({t.serial})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Valor</Label>
              <Input
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                placeholder="0.00"
              />
            </div>

            <div>
              <Label>Método</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um método" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pix">PIX</SelectItem>
                  <SelectItem value="credit">Crédito</SelectItem>
                  <SelectItem value="debit">Débito</SelectItem>
                  <SelectItem value="cash">Dinheiro</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              <Button className="flex-1 rounded-full" onClick={handleSendToSmartPos} disabled={!terminalId || sendPayment.isPending}>
                {sendPayment.isPending ? "Enviando..." : "Enviar para SmartPOS"}
              </Button>
              <Button variant="outline" className="flex-1 rounded-full" onClick={handleRegisterPayment} disabled={registerPayment.isPending}>
                {registerPayment.isPending ? "Registrando..." : "Registrar no Sistema"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pagamentos Recentes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-xl border border-border/70"><table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase text-muted-foreground">
                  <th>Terminal</th>
                  <th>Método</th>
                  <th>Valor</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments?.map((p) => (
                  <tr key={p.id} className="border-b border-border/50">
                    <td>{p.terminalName}</td>
                    <td>{p.method}</td>
                    <td className="num">{brl(p.amount_cents)}</td>
                    <td>{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}