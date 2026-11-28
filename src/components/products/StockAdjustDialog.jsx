import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { adjustStock } from "@/lib/server/workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function StockAdjustDialog({ open, product, direction = "in", onClose, onSaved }) {
  const adjust = useServerFn(adjustStock);
  const [quantity, setQuantity] = useState("1");
  const [side, setSide] = useState("in");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuantity("1");
    setSide(direction);
  }, [open, direction, product?.id]);

  const save = async () => {
    const amount = Number(quantity);
    if (!amount || amount <= 0) return toast.error("Informe uma quantidade maior que zero.");
    setSaving(true);
    try {
      const result = await adjust({ data: { productId: product.id, quantity: Math.round(amount), direction: side } });
      toast.success(`Saldo atualizado para ${result.stock} un.`);
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error?.message || "Não foi possível ajustar o estoque.");
    } finally {
      setSaving(false);
    }
  };

  if (!product) return null;
  const current = Number(product.stock_quantity || 0);
  const preview = side === "in" ? current + (Number(quantity) || 0) : current - (Number(quantity) || 0);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Ajustar estoque</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-[12.5px] text-muted-foreground">
            {product.name} · saldo atual <span className="num text-foreground">{current} un.</span>
          </p>

          <div className="grid grid-cols-2 gap-2">
            {[
              ["in", "Entrada"],
              ["out", "Saída"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSide(key)}
                className={`rounded-lg border px-3 py-2 text-[12.5px] ${
                  side === key ? "border-primary bg-primary/5" : "border-border text-muted-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label>Quantidade</Label>
            <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} inputMode="numeric" />
          </div>

          <p className="text-[11.5px] text-muted-foreground">
            Novo saldo: <span className="num text-foreground">{preview}</span> un.
          </p>

          <Button className="w-full rounded-full" onClick={save} disabled={saving || preview < 0}>
            {saving ? "Salvando…" : "Confirmar ajuste"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}