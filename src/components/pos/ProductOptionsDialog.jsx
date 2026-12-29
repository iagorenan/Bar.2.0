import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, ExternalLink, Image as ImageIcon, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { brl } from "@/lib/format";
import { isGooglePhotosShareUrl } from "@/lib/image-url";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const optionKey = (group, index) => `${group.id}:${index}`;

export default function ProductOptionsDialog({ product, groups = [], onClose, onAdd }) {
  const [selected, setSelected] = useState([]);
  const [notes, setNotes] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [step, setStep] = useState(0);

  const productGroups = useMemo(
    () => groups.filter((group) => (product?.addon_group_ids || []).includes(group.id)),
    [groups, product],
  );

  useEffect(() => {
    setSelected([]);
    setNotes("");
    setQuantity(1);
    setStep(0);
  }, [product?.id]);

  const selectionCount = (group) => (group.items || []).reduce(
    (count, _item, index) => count + Number(selected.includes(optionKey(group, index))),
    0,
  );

  const addons = productGroups.flatMap((group) => (group.items || [])
    .map((item, index) => ({ item, key: optionKey(group, index) }))
    .filter(({ key }) => selected.includes(key))
    .map(({ item }) => item));
  const unitExtra = addons.reduce((sum, item) => sum + Number(item.price_cents || 0), 0);
  const total = ((product?.price_cents || 0) + unitExtra) * quantity;

  const toggle = (group, index) => {
    const key = optionKey(group, index);
    const max = Math.max(1, Number(group.max_select) || 1);
    const count = selectionCount(group);
    if (selected.includes(key)) {
      setSelected((current) => current.filter((item) => item !== key));
    } else if (count < max) {
      setSelected((current) => [...current, key]);
    }
  };

  const confirm = () => {
    const missing = productGroups.find((group) => selectionCount(group) < Number(group.min_select || 0));
    if (missing) {
      const minimum = Number(missing.min_select || 0);
      toast.error(`Escolha pelo menos ${minimum} ${minimum === 1 ? "opção" : "opções"} em “${missing.name}”.`);
      return;
    }
    onAdd(product, { quantity, addons, notes });
    setSelected([]);
    setNotes("");
    setQuantity(1);
    onClose();
  };

  return (
    <Dialog open={Boolean(product)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:rounded-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4 pr-12 text-left sm:px-6">
          <DialogTitle className="break-words font-display text-lg leading-snug sm:text-xl">{product?.name}</DialogTitle>
          {product?.description && <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">{product.description}</p>}
          <div role="tablist" aria-label="Etapas de personalização" className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {["Produto", "Adicionais"].map((label, index) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={step === index}
                aria-controls="product-options-panel"
                onClick={() => setStep(index)}
                className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${step === index ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                <span className="mr-1.5 text-[10px] text-primary">0{index + 1}</span>{label}
                {index === 1 && productGroups.length > 0 && <span className="ml-1.5 text-[10px] font-normal">({productGroups.length})</span>}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div
          id="product-options-panel"
          role="tabpanel"
          aria-label={step === 0 ? "Produto" : "Adicionais"}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
        >
          {step === 0 ? (
            <>
              {product?.image_url && !isGooglePhotosShareUrl(product.image_url) && (
                <img src={product.image_url} alt={product.name} className="max-h-52 w-full rounded-xl border border-border object-cover object-center sm:max-h-60" loading="lazy" />
              )}
              {product?.image_url && isGooglePhotosShareUrl(product.image_url) && <a href={product.image_url} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-4 text-sm text-primary hover:bg-muted"><ImageIcon className="h-4 w-4" />Abrir foto no Google Fotos <ExternalLink className="h-3.5 w-3.5" /></a>}
              <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3">
                <span className="text-sm text-muted-foreground">Preço do produto</span>
                <span className="num text-lg font-semibold">{brl(product?.price_cents || 0)}</span>
              </div>
              <p className="text-xs text-muted-foreground">Confira o produto e a quantidade. Na próxima etapa você escolhe os adicionais.</p>
            </>
          ) : productGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center">
              <p className="text-sm font-medium">Este produto não tem adicionais</p>
              <p className="mt-1 text-xs text-muted-foreground">Você pode adicionar uma observação antes de incluir na comanda.</p>
            </div>
          ) : productGroups.map((group) => {
            const count = selectionCount(group);
            const minimum = Number(group.min_select || 0);
            const maximum = Math.max(1, Number(group.max_select) || 1);
            const required = minimum > 0;
            return (
              <section key={group.id} aria-labelledby={`addon-group-${group.id}`} className="rounded-xl border border-border bg-card p-3 sm:p-4">
                <div className="mb-3 flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 id={`addon-group-${group.id}`} className="break-words text-sm font-semibold leading-snug">{group.name}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {required ? "Obrigatório" : "Opcional"} · {minimum > 0 ? `escolha de ${minimum} a ${maximum}` : `escolha até ${maximum}`}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium tabular-nums ${count >= minimum && count > 0 ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`} aria-live="polite">
                    {count}/{maximum}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(group.items || []).map((item, index) => {
                    const isSelected = selected.includes(optionKey(group, index));
                    const maxReached = count >= maximum && !isSelected;
                    return (
                      <button
                        key={`${optionKey(group, index)}:${item.name}`}
                        type="button"
                        onClick={() => toggle(group, index)}
                        disabled={maxReached}
                        aria-pressed={isSelected}
                        className={`flex min-h-12 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45 ${isSelected ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border bg-background hover:border-primary/40"}`}
                      >
                        <span className="min-w-0 break-words text-xs font-medium leading-snug sm:text-[13px]">{item.name}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="num whitespace-nowrap text-[11px] text-muted-foreground">{item.price_cents > 0 ? `+ ${brl(item.price_cents)}` : "Grátis"}</span>
                          <span className={`grid h-5 w-5 place-items-center rounded-full border ${isSelected ? "border-primary bg-primary text-primary-foreground" : "border-border text-transparent"}`} aria-hidden="true"><Check className="h-3 w-3" /></span>
                        </span>
                      </button>
                    );
                  })}
                  {(group.items || []).length === 0 && <p className="col-span-full rounded-lg bg-muted/50 px-3 py-4 text-center text-xs text-muted-foreground">Nenhuma opção disponível neste grupo.</p>}
                </div>
              </section>
            );
          })}

          {step === 1 && <div className="space-y-1.5">
            <label htmlFor="product-order-notes" className="text-xs font-medium">Observação do pedido <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <Input id="product-order-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Ex.: sem cebola, ponto da carne…" maxLength={200} />
          </div>}
        </div>

        <div className="shrink-0 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:py-4">
          <div className="flex items-center justify-between gap-3 sm:justify-start">
            <span className="text-xs font-medium text-muted-foreground">Quantidade</span>
            <div className="flex items-center gap-3 rounded-full border border-border px-2 py-1">
              <button type="button" aria-label="Diminuir quantidade" onClick={() => setQuantity((current) => Math.max(1, current - 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><Minus className="h-3.5 w-3.5" /></button>
              <span className="num w-6 text-center text-sm font-semibold">{quantity}</span>
              <button type="button" aria-label="Aumentar quantidade" onClick={() => setQuantity((current) => Math.min(99, current + 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <Button className="mt-3 h-11 w-full rounded-xl text-sm font-semibold" onClick={() => step === 0 ? setStep(1) : confirm()}>
            {step === 0 ? <><span>Continuar para adicionais</span><ChevronRight className="ml-2 h-4 w-4" /></> : `Adicionar ao pedido · ${brl(total)}`}
          </Button>
          {step === 1 && <button type="button" onClick={() => setStep(0)} className="mt-2 min-h-9 w-full text-xs font-medium text-muted-foreground hover:text-foreground">Voltar ao produto</button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
