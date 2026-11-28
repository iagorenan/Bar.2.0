import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { brl, centsToInput, toCents } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const emptyItem = { name: "", price: "" };

export default function AddonGroupDialog({ open, group, organizationId, establishmentId, onClose, onSaved }) {
  const [name, setName] = useState("");
  const [minSelect, setMinSelect] = useState(0);
  const [maxSelect, setMaxSelect] = useState(1);
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (group) {
      setName(group.name);
      setMinSelect(group.min_select ?? 0);
      setMaxSelect(group.max_select ?? 1);
      setItems((group.items || []).map((item) => ({ name: item.name, price: centsToInput(item.price_cents) })));
    } else {
      setName("");
      setMinSelect(0);
      setMaxSelect(1);
      setItems([{ ...emptyItem }]);
    }
  }, [group]);

  const updateItem = (index, key, value) =>
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [key]: value } : item)));

  const save = async () => {
    if (!name.trim()) return toast.error("Dê um nome ao grupo.");
    const clean = items.filter((item) => item.name.trim()).map((item) => ({ name: item.name.trim(), price_cents: toCents(item.price) }));
    setSaving(true);
    try {
      const payload = {
        organization_id: organizationId,
        establishment_id: establishmentId,
        name: name.trim(),
        min_select: Number(minSelect) || 0,
        max_select: Number(maxSelect) || 1,
        active: true,
        items: clean,
      };
      if (group) await mesaApi.entities.AddonGroup.update(group.id, payload);
      else await mesaApi.entities.AddonGroup.create(payload);
      toast.success("Adicionais salvos.");
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error?.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{group ? "Editar adicionais" : "Novo grupo de adicionais"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Nome do grupo</Label>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ponto da carne / Extras" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Mínimo</Label>
              <Input type="number" value={minSelect} onChange={(event) => setMinSelect(event.target.value)} min={0} />
            </div>
            <div className="space-y-1.5">
              <Label>Máximo</Label>
              <Input type="number" value={maxSelect} onChange={(event) => setMaxSelect(event.target.value)} min={1} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Opções</Label>
            {items.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input
                  value={item.name}
                  onChange={(event) => updateItem(index, "name", event.target.value)}
                  placeholder="Bacon extra"
                  className="flex-1"
                />
                <Input
                  value={item.price}
                  onChange={(event) => updateItem(index, "price", event.target.value)}
                  placeholder="0,00"
                  inputMode="decimal"
                  className="w-24"
                />
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setItems((prev) => [...prev, { ...emptyItem }])}
              className="inline-flex items-center gap-1 text-[11.5px] text-primary"
            >
              <Plus className="h-3 w-3" /> adicionar opção
            </button>
          </div>

          <Button className="w-full rounded-full" onClick={save} disabled={saving}>
            {saving ? "Salvando…" : "Salvar adicionais"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}