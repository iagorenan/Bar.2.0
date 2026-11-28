import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { slugify } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authed/app/settings")({
  component: SettingsPage,
  head: () => ({ meta: [{ title: "Configurações · MesaOS" }] }),
});

const fields = [
  ["name", "Nome do estabelecimento"],
  ["phone", "Telefone"],
  ["whatsapp", "WhatsApp"],
  ["address_line", "Endereço"],
  ["city", "Cidade"],
  ["state", "UF"],
  ["opening_hours", "Horário de funcionamento"],
  ["logo_url", "URL do logotipo"],
  ["banner_url", "URL da imagem de capa"],
  ["primary_color", "Cor principal (hex)"],
];

function SettingsPage() {
  const { establishment, organization, refresh } = useWorkspace();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!establishment) return;
    setForm({
      name: establishment.name || "",
      description: establishment.description || "",
      slug: establishment.slug || "",
      phone: establishment.phone || "",
      whatsapp: establishment.whatsapp || "",
      address_line: establishment.address_line || "",
      city: establishment.city || "",
      state: establishment.state || "",
      opening_hours: establishment.opening_hours || "",
      logo_url: establishment.logo_url || "",
      banner_url: establishment.banner_url || "",
      primary_color: establishment.primary_color || "#BC4A22",
      is_open: establishment.is_open !== false,
      payment_cash_enabled: establishment.payment_cash_enabled !== false,
      payment_card_enabled: establishment.payment_card_enabled !== false,
      payment_pix_enabled: establishment.payment_pix_enabled !== false,
      pix_key: establishment.pix_key || "",
      pix_key_type: establishment.pix_key_type || "",
      pix_receiver_name: establishment.pix_receiver_name || establishment.name || "",
      pix_receiver_city: establishment.pix_receiver_city || establishment.city || "",
    });
  }, [establishment]);

  if (!form) return <p className="text-sm text-muted-foreground">Carregando…</p>;

  const save = async () => {
    setSaving(true);
    try {
      const slug = slugify(form.slug || form.name);
      if (slug !== establishment.slug) {
        const existing = await mesaApi.entities.Establishment.filter({ slug });
        if (existing.some((item) => item.id !== establishment.id)) {
          toast.error("Esse endereço público já está em uso.");
          setSaving(false);
          return;
        }
      }
      await mesaApi.entities.Establishment.update(establishment.id, { ...form, slug });
      refresh();
      toast.success("Configurações salvas.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Conta"
        title="Configurações"
        description="Identidade visual, contato e formas de pagamento — o mesmo dado aparece no site de delivery e no QR Menu."
      />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(([key, label]) => (
              <div key={key} className={`space-y-1.5 ${key === "name" || key === "address_line" ? "sm:col-span-2" : ""}`}>
                <Label>{label}</Label>
                <Input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
              </div>
            ))}
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Descrição pública</Label>
              <Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Espetinhos na brasa desde 2010" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Endereço público (slug)</Label>
              <Input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} />
              <p className="text-[10.5px] text-muted-foreground">Seu site fica em /r/{slugify(form.slug || form.name) || "…"}</p>
            </div>
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-[13px] font-medium">Operação</h2>
            <button
              type="button"
              onClick={() => setForm({ ...form, is_open: !form.is_open })}
              className={`mt-3 flex w-full items-center justify-between rounded-lg border px-3 py-2 text-[12.5px] ${
                form.is_open ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-border text-muted-foreground"
              }`}
            >
              {form.is_open ? "Aberto para pedidos" : "Fechado no momento"}
              <span className="text-[10px] uppercase tracking-[0.12em]">alternar</span>
            </button>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-[13px] font-medium">Formas de pagamento</h2>
            <div className="mt-3 space-y-2">
              {[
                ["payment_cash_enabled", "Dinheiro"],
                ["payment_card_enabled", "Cartão (débito/crédito)"],
                ["payment_pix_enabled", "Pix"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setForm({ ...form, [key]: !form[key] })}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-[12.5px] ${
                    form[key] ? "border-primary bg-primary/5" : "border-border text-muted-foreground"
                  }`}
                >
                  {label}
                  <span className="text-[10px] uppercase tracking-[0.12em]">{form[key] ? "ativo" : "inativo"}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-[13px] font-medium">Organização</h2>
            <p className="mt-1 text-[12px] text-muted-foreground">{organization?.legal_name}</p>
            <p className="text-[11px] text-muted-foreground">{organization?.document || "documento não informado"}</p>
            <p className="mt-2 text-[10.5px] text-muted-foreground">
              Os dados da empresa são alterados pelo suporte do MesaOS para manter o histórico de cobrança.
            </p>
          </section>
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-[13px] font-medium">Pix copia e cola</h2>
            <p className="mt-1 text-[10.5px] text-muted-foreground">A chave é usada para gerar um BR Code válido com o valor de cada cobrança.</p>
            <div className="mt-3 space-y-2">
              <Input value={form.pix_key} onChange={(event) => setForm({ ...form, pix_key: event.target.value })} placeholder="Chave Pix" />
              <Input value={form.pix_key_type} onChange={(event) => setForm({ ...form, pix_key_type: event.target.value })} placeholder="Tipo da chave (CPF, CNPJ, e-mail, telefone ou aleatória)" />
              <Input value={form.pix_receiver_name} onChange={(event) => setForm({ ...form, pix_receiver_name: event.target.value })} placeholder="Nome do recebedor" />
              <Input value={form.pix_receiver_city} onChange={(event) => setForm({ ...form, pix_receiver_city: event.target.value })} placeholder="Cidade do recebedor" />
            </div>
          </section>
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <Button className="rounded-full" onClick={save} disabled={saving}>
          {saving ? "Salvando…" : "Salvar configurações"}
        </Button>
      </div>
    </div>
  );
}