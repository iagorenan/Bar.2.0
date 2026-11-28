import { useMemo, useState } from "react";
import { brl } from "@/lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ProductOptionsDialog({ product, groups = [], onClose, onAdd }) {
  const [selected, setSelected] = useState([]);
  const [notes, setNotes] = useState("");
  const [quantity, setQuantity] = useState(1);

  const productGroups = useMemo(
    () => groups.filter((group) => (product?.addon_group_ids || []).includes(group.id)),
    [groups, product],
  );

  const toggle = (name) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]));

  const addons = productGroups.flatMap((group) => group.items || []).filter((item) => selected.includes(item.name));
  const unitExtra = addons.reduce((sum, item) => sum + Number(item.price_cents || 0), 0);
  const total = ((product?.price_cents || 0) + unitExtra) * quantity;

  const confirm = () => {
    onAdd(product, { quantity, addons, notes });
    setSelected([]);
    setNotes("");
    setQuantity(1);
    onClose();
  };

  return (
    <Dialog open={Boolean(product)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{product?.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {product?.image_url && (
            <img
              src={product.image_url}
              alt={product.name}
              className="h-48 w-full rounded-xl border border-border object-cover object-center"
            />
          )}
          {product?.description && <p className="text-[13px] text-muted-foreground">{product.description}</p>}

          {productGroups.map((group) => (
            <div key={group.id}>
              <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{group.name}</p>
              <div className="mt-2 space-y-1.5">
                {(group.items || []).map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => toggle(item.name)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-[13px] transition-colors ${
                      selected.includes(item.name) ? "border-primary bg-primary/5" : "border-border"
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="num text-[12px] text-muted-foreground">
                      {item.price_cents > 0 ? `+ ${brl(item.price_cents)}` : "grátis"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Observação</p>
            <Input
              className="mt-2"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="sem cebola, ponto da carne…"
              maxLength={200}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border px-3 py-2">
            <span className="text-[12px] text-muted-foreground">Quantidade</span>
            <div className="flex items-center gap-3">
              <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="h-7 w-7 rounded-full border border-border">
                −
              </button>
              <span className="num w-4 text-center text-[13px]">{quantity}</span>
              <button onClick={() => setQuantity((q) => Math.min(99, q + 1))} className="h-7 w-7 rounded-full border border-border">
                +
              </button>
            </div>
          </div>

          <Button className="w-full rounded-full" onClick={confirm}>
            Adicionar · {brl(total)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}