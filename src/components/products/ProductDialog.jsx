import { useEffect, useState } from "react";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { centsToInput, sectorLabel, toCents } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExternalLink } from "lucide-react";
import { isGooglePhotosShareUrl } from "@/lib/image-url";

const empty = {
  name: "",
  category_id: "",
  description: "",
  price: "",
  cost: "",
  image_url: "",
  production_sector: "kitchen",
  prep_minutes: 15,
  track_stock: false,
  stock_quantity: 0,
  available: true,
  delivery_enabled: true,
  qr_menu_enabled: true,
  addon_group_ids: [],
};

export default function ProductDialog({ open, product, categories, groups, organizationId, establishmentId, onClose, onSaved }) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (product)
      setForm({
        ...empty,
        ...product,
        price: centsToInput(product.price_cents),
        cost: product.cost_cents ? centsToInput(product.cost_cents) : "",
        addon_group_ids: product.addon_group_ids || [],
      });
    else setForm({ ...empty, category_id: categories?.[0]?.id || "" });
  }, [product, categories]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
  const toggle = (key) => () => setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  const toggleGroup = (id) =>
    setForm((prev) => ({
      ...prev,
      addon_group_ids: prev.addon_group_ids.includes(id)
        ? prev.addon_group_ids.filter((item) => item !== id)
        : [...prev.addon_group_ids, id],
    }));

  const save = async () => {
    if (!form.name.trim()) return toast.error("Informe o nome do produto.");
    const cents = toCents(form.price);
    if (cents <= 0) return toast.error("Informe o preço de venda.");
    setSaving(true);
    try {
      const payload = {
        organization_id: organizationId,
        establishment_id: establishmentId,
        name: form.name.trim(),
        category_id: form.category_id || "",
        description: form.description,
        price_cents: cents,
        cost_cents: toCents(form.cost),
        image_url: form.image_url,
        production_sector: form.production_sector,
        prep_minutes: Number(form.prep_minutes) || 0,
        track_stock: form.track_stock,
        available: form.available,
        delivery_enabled: form.delivery_enabled,
        qr_menu_enabled: form.qr_menu_enabled,
        addon_group_ids: form.addon_group_ids,
      };
      if (product) await mesaApi.entities.Product.update(product.id, payload);
      else await mesaApi.entities.Product.create(payload);
      toast.success(product ? "Produto atualizado." : "Produto criado.");
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error?.message || "Não foi possível salvar o produto.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{product ? "Editar produto" : "Novo produto"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Nome</Label>
            <Input value={form.name} onChange={set("name")} placeholder="Espeto de picanha" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <select
                value={form.category_id}
                onChange={set("category_id")}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
              >
                <option value="">Sem categoria</option>
                {(categories || []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Setor de produção</Label>
              <select
                value={form.production_sector}
                onChange={set("production_sector")}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
              >
                {Object.entries(sectorLabel).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Preço de venda (R$)</Label>
              <Input value={form.price} onChange={set("price")} inputMode="decimal" placeholder="0,00" />
            </div>
            <div className="space-y-1.5">
              <Label>Custo (R$)</Label>
              <Input value={form.cost} onChange={set("cost")} inputMode="decimal" placeholder="0,00" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Descrição</Label>
            <Input value={form.description} onChange={set("description")} placeholder="com farofa e vinagrete" />
          </div>
          <div className="space-y-1.5">
            <Label>Imagem do produto</Label>
            <Input value={form.image_url} onChange={set("image_url")} placeholder="URL direta da imagem ou link compartilhado" />
            <p className="text-[10.5px] leading-relaxed text-muted-foreground">Recomendado: foto quadrada (1:1), 800 × 800 px; mínimo 400 × 400 px. Use JPG, PNG ou WebP e comprima para até 2 MB antes de hospedar. Cole uma URL direta da imagem para ela aparecer no cardápio.</p>
            {isGooglePhotosShareUrl(form.image_url) ? <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-relaxed text-muted-foreground"><p>Este link compartilhado foi recebido, mas abre uma página do Google Fotos e não pode ser usado como imagem do produto.</p><a href={form.image_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline">Abrir no Google Fotos <ExternalLink className="h-3 w-3" /></a><p className="mt-2">Para exibir a foto no cardápio, cole o endereço direto do arquivo de imagem.</p></div> : form.image_url && <img src={form.image_url} alt="Prévia quadrada da foto do produto no cardápio" className="h-28 w-28 rounded-xl border border-border object-cover object-center" loading="lazy" />}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Tempo de preparo (min)</Label>
              <Input type="number" value={form.prep_minutes} onChange={set("prep_minutes")} />
            </div>
            <div className="space-y-1.5">
              <Label>Estoque atual</Label>
              <Input
                type="number"
                value={form.stock_quantity}
                onChange={set("stock_quantity")}
                disabled={!form.track_stock}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              ["track_stock", "Controlar estoque"],
              ["available", "Disponível"],
              ["delivery_enabled", "Vender no delivery"],
              ["qr_menu_enabled", "Vender no QR Menu"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={toggle(key)}
                className={`rounded-full border px-3 py-1.5 text-[11.5px] transition-colors ${
                  form[key] ? "border-primary bg-primary/5 text-foreground" : "border-border text-muted-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(groups || []).length > 0 && (
            <div>
              <Label>Adicionais</Label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {groups.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className={`rounded-full border px-3 py-1.5 text-[11.5px] ${
                      form.addon_group_ids.includes(group.id)
                        ? "border-primary bg-primary/5"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    {group.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <Button className="w-full rounded-full" onClick={save} disabled={saving}>
            {saving ? "Salvando…" : "Salvar produto"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
