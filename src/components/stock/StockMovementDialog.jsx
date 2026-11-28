import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { useWorkspace } from "@/lib/workspace";

const empty = {
  quantity: 1,
  direction: "in",
};

export default function StockMovementDialog({
  open,
  product,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const establishment = useWorkspace();

  useEffect(() => {
    if (!open) return;
    setForm({ quantity: 1, direction });
  }, [open, direction]);

  const save = async () => {
    const amount = Number(form.quantity);
    if (!amount || amount <= 0) return toast.error("Informe uma quantidade maior que zero.");
    setSaving(true);
    try {
      const result = await mesaApi.stock.adjust({
        data: { productId: product.id, quantity: Math.round(amount), direction: form.direction },
      });
      toast.success(
        `Saldo atualizado para ${result.stock} ${product.unit_measure || "un."}.`,
      );
      setSaving(false);
      onClose();
      onSaved();
    } catch (error) {
      setSaving(false);
      toast.error(error?.message || "Não foi possível ajustar o estoque.");
    }
  };

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogContent className="space-y-4">
        <DialogTitle>
          {form.direction === "in"
            ? `Entrada de estoque — ${product?.name}`
            : `Saída de estoque — ${product?.name}`}
        </DialogTitle>

        <div className="space-y-3">
          <Label>Produto</Label>
          <p className="text-[12px] font-medium text-muted-foreground">{product?.name || "—"}</p>

          <Label>Quantidade</Label>
          <Input
            type="number"
            min="1"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
            className="w-full"
            disabled={true}
          />
          <p className="text-[10px] text-muted-foreground">
            Este ajuste atualizará o estoque do produto.
          </p>

          {form.direction === "in" && (
            <Label>Entrada</Label>
          )}
          {form.direction === "out" && (
            <Label>Saída</Label>
          )}
        </div>

        <div>
          <Button className="w-full rounded-full" onClick={save} disabled={saving}>
            {saving ? "Salvando…" : "Confirmar ajuste"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}