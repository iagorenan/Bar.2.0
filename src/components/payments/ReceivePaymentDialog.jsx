import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { registerPayment, requestSmartPosPayment } from "@/lib/server/workspace";
import { brl, centsToInput, methodLabel, toCents } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function ReceivePaymentDialog({ target, onClose, onDone }) {
  const receive = useServerFn(registerPayment);
  const smartPosPayment = useServerFn(requestSmartPosPayment);
  const [amount, setAmount] = useState(target ? centsToInput(target.dueCents) : "");
  const [method, setMethod] = useState("pix");
  const [saving, setSaving] = useState(false);
  const idempotency = useRef({ scope: "", key: "" });

  const submit = async (event) => {
    event.preventDefault();
    const cents = toCents(amount);
    if (cents <= 0) return toast.error("Informe um valor válido.");
    const scope = `${target?.type}:${target?.id}:${cents}:${method}`;
    if (idempotency.current.scope !== scope) idempotency.current = { scope, key: crypto.randomUUID() };
    setSaving(true);
    try {
      if (["credit", "debit"].includes(method)) {
        await smartPosPayment({
          data: {
            orderId: target.type === "order" ? target.id : undefined,
            tabId: target.type === "tab" ? target.id : undefined,
            amountCents: cents,
            method,
            idempotencyKey: idempotency.current.key,
          },
        });
        toast.success("Pagamento enviado para o Smart POS. Aguardando confirmação…");
      } else {
        const result = await receive({
          data: {
            orderId: target.type === "order" ? target.id : undefined,
            tabId: target.type === "tab" ? target.id : undefined,
            amountCents: cents,
            method,
            idempotencyKey: idempotency.current.key,
          },
        });
        toast.success(result?.tabClosed ? "Pagamento registrado e comanda fechada." : "Pagamento registrado.");
      }
      onDone?.();
      onClose();
    } catch (error) {
      toast.error(error?.message || "Não foi possível registrar o pagamento.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Receber {target?.label}</DialogTitle>
        </DialogHeader>
        {target && (
          <form onSubmit={submit} className="space-y-3">
            <div className="rounded-xl bg-secondary/50 px-3 py-2 text-[12px] text-muted-foreground">
              Saldo devedor: <span className="num text-foreground">{brl(target.dueCents)}</span>
            </div>
            <div className="space-y-1.5">
              <Label>Valor recebido</Label>
              <Input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1.5">
              <Label>Modalidade</Label>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
              >
                {Object.entries(methodLabel).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10.5px] leading-relaxed text-muted-foreground">
              O valor é conferido no servidor contra o saldo da comanda. Crédito e débito são enviados ao Smart POS e só ficam pagos após confirmação da ConnectTEF.
            </p>
            <Button type="submit" className="w-full rounded-full" disabled={saving}>
              {saving ? "Processando…" : ["credit", "debit"].includes(method) ? "Enviar ao Smart POS" : "Confirmar recebimento"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
