import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, ExternalLink, Plus } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { slugify } from "@/lib/format";
import { createWorkspaceEstablishment } from "@/lib/server/workspace";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/common/QueryFeedback";
import { isGooglePhotosShareUrl } from "@/lib/image-url";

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
  ["logo_url", "URL do logotipo", "Imagem quadrada (1:1). Recomendado: 512 × 512 px; JPG, PNG ou WebP."],
  ["banner_url", "URL da capa do site e do cardápio", "Imagem horizontal (3:1). Recomendado: 1.920 × 640 px; mantenha textos e elementos importantes no centro, pois as laterais podem ser cortadas em celulares."],
  ["primary_color", "Cor principal (hex)"],
];

function SettingsPage() {
  const { establishment, establishments, organization, plan, refresh } = useWorkspace();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [newEstablishment, setNewEstablishment] = useState({ name: "", city: "", phone: "" });
  const [creatingEstablishment, setCreatingEstablishment] = useState(false);
  const createEstablishment = useServerFn(createWorkspaceEstablishment);
  const establishmentLimit = Number(plan?.establishment_limit ?? 1);
  const establishmentLimitReached = establishments.length >= establishmentLimit;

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

  if (!form) return <div className="space-y-5"><PageHeader eyebrow="Conta" title="Configurações" description="Identidade visual, contato e formas de pagamento do estabelecimento." /><LoadingState label="Carregando dados do estabelecimento…" /></div>;

  const save = async () => {
    setSaving(true);
    try {
      const current = { ...form, slug: slugify(form.slug || form.name) };
      const original = {
        name: establishment.name || "", description: establishment.description || "", slug: establishment.slug || "",
        phone: establishment.phone || "", whatsapp: establishment.whatsapp || "", address_line: establishment.address_line || "",
        city: establishment.city || "", state: establishment.state || "", opening_hours: establishment.opening_hours || "",
        logo_url: establishment.logo_url || "", banner_url: establishment.banner_url || "", primary_color: establishment.primary_color || "#BC4A22",
        is_open: establishment.is_open !== false,
        payment_cash_enabled: establishment.payment_cash_enabled !== false,
        payment_card_enabled: establishment.payment_card_enabled !== false,
        payment_pix_enabled: establishment.payment_pix_enabled !== false,
        pix_key: establishment.pix_key || "", pix_key_type: establishment.pix_key_type || "",
        pix_receiver_name: establishment.pix_receiver_name || establishment.name || "",
        pix_receiver_city: establishment.pix_receiver_city || establishment.city || "",
      };
      const submitted = Object.fromEntries(Object.entries(current).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(original[key])));
      if (!Object.keys(submitted).length) {
        toast.success("As configurações já estão atualizadas.");
        return;
      }
      const slug = submitted.slug;
      if (slug && slug !== establishment.slug) {
        const existing = await mesaApi.entities.Establishment.filter({ slug });
        if (existing.some((item) => item.id !== establishment.id)) {
          toast.error("Esse endereço público já está em uso.");
          setSaving(false);
          return;
        }
      }
      const persisted = await mesaApi.entities.Establishment.update(establishment.id, submitted);
      const failedField = Object.entries(submitted).find(([key, value]) => JSON.stringify(persisted?.[key]) !== JSON.stringify(value));
      if (failedField) throw new Error(`O banco não confirmou o campo "${failedField[0]}". Tente salvar novamente.`);
      await refresh();
      toast.success("Configurações do estabelecimento salvas.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const storedPixSettings = {
    pix_key: establishment.pix_key || "",
    pix_key_type: establishment.pix_key_type || "",
    pix_receiver_name: establishment.pix_receiver_name || establishment.name || "",
    pix_receiver_city: establishment.pix_receiver_city || establishment.city || "",
  };
  const pixSettingsSaved = Object.entries(storedPixSettings).every(([key, value]) => String(form[key] || "").trim() === String(value).trim());

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Conta"
        title="Configurações"
        description="Identidade visual, contato e formas de pagamento — o mesmo dado aparece no site de delivery e no QR Menu."
        action={<Button type="button" className="w-full rounded-xl sm:w-auto" onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar alterações"}</Button>}
      />

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,.75fr)]">
        <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 border-b border-border/70 pb-4"><p className="text-xs font-semibold text-primary">Perfil público</p><h2 className="mt-1 font-display text-base font-semibold">Identidade e contato</h2><p className="mt-1 text-sm text-muted-foreground">Esses dados aparecem para clientes no cardápio e nos pedidos.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(([key, label, hint]) => (
              <div key={key} className={`space-y-1.5 ${key === "name" || key === "address_line" ? "sm:col-span-2" : ""}`}>
                <Label>{label}</Label>
                <Input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} placeholder={key.endsWith("_url") ? "https://…" : undefined} maxLength={key.endsWith("_url") ? 10000 : undefined} />
                {hint && <p className="text-[11px] leading-relaxed text-muted-foreground">{hint} Este campo recebe o endereço público da imagem (até 10.000 caracteres).</p>}
                {hint && isGooglePhotosShareUrl(form[key]) ? <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-relaxed text-muted-foreground"><p>Link compartilhado do Google Fotos recebido. Ele abre o álbum, mas não pode ser exibido como imagem incorporada no site.</p><a href={form[key]} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline">Abrir no Google Fotos <ExternalLink className="h-3 w-3" /></a><p className="mt-2">Para mostrar a foto no site, use uma URL direta do arquivo de imagem.</p></div> : hint && form[key] && <img src={form[key]} alt={`Prévia: ${label}`} className={`mt-2 rounded-xl border border-border object-cover ${key === "logo_url" ? "h-20 w-20" : "aspect-[3/1] w-full max-w-xl"}`} loading="lazy" />}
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
          <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
            <p className="text-xs font-semibold text-primary">Disponibilidade</p><h2 className="mt-1 font-display text-base font-semibold">Operação</h2>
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

          <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
            <p className="text-xs font-semibold text-primary">Recebimentos</p><h2 className="mt-1 font-display text-base font-semibold">Formas de pagamento</h2>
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

          <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
            <p className="text-xs font-semibold text-primary">Conta MesaOS</p><h2 className="mt-1 font-display text-base font-semibold">Organização</h2>
            <p className="mt-1 text-[12px] text-muted-foreground">{organization?.legal_name}</p>
            <p className="text-[11px] text-muted-foreground">{organization?.document || "documento não informado"}</p>
            <p className="mt-2 text-[10.5px] text-muted-foreground">
              Os dados da empresa são alterados pelo suporte do MesaOS para manter o histórico de cobrança.
            </p>
          </section>
          <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-xs font-semibold text-primary">Unidades da conta</p><h2 className="mt-1 font-display text-base font-semibold">Estabelecimentos</h2><p className="mt-1 text-xs text-muted-foreground">{establishments.length} de {Number.isFinite(establishmentLimit) ? establishmentLimit : "—"} no plano</p></div>
              <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </div>
            {establishmentLimitReached ? (
              <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">Seu plano atingiu o limite de estabelecimentos. Consulte sua assinatura para mudar de plano.</p>
            ) : (
              <form className="mt-3 space-y-2" onSubmit={async (event) => {
                event.preventDefault();
                setCreatingEstablishment(true);
                try {
                  await createEstablishment({ data: newEstablishment });
                  setNewEstablishment({ name: "", city: "", phone: "" });
                  await refresh();
                  toast.success("Estabelecimento cadastrado.");
                } catch (error) {
                  toast.error(error?.message || "Não foi possível cadastrar o estabelecimento.");
                } finally {
                  setCreatingEstablishment(false);
                }
              }}>
                <Label htmlFor="new-establishment-name" className="sr-only">Nome do novo estabelecimento</Label>
                <Input id="new-establishment-name" value={newEstablishment.name} onChange={(event) => setNewEstablishment({ ...newEstablishment, name: event.target.value })} placeholder="Nome do estabelecimento" minLength={2} maxLength={120} required />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input aria-label="Cidade do novo estabelecimento" value={newEstablishment.city} onChange={(event) => setNewEstablishment({ ...newEstablishment, city: event.target.value })} placeholder="Cidade" maxLength={80} />
                  <Input aria-label="Telefone do novo estabelecimento" value={newEstablishment.phone} onChange={(event) => setNewEstablishment({ ...newEstablishment, phone: event.target.value })} placeholder="Telefone" maxLength={30} />
                </div>
                <Button className="w-full" type="submit" size="sm" disabled={creatingEstablishment || newEstablishment.name.trim().length < 2}>
                  <Plus className="mr-1.5 h-4 w-4" />{creatingEstablishment ? "Cadastrando…" : "Adicionar estabelecimento"}
                </Button>
              </form>
            )}
          </section>

          <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
            <p className="text-xs font-semibold text-primary">Recebimentos</p><h2 className="mt-1 font-display text-base font-semibold">Pix copia e cola</h2>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">Salve a chave neste estabelecimento. O código Pix com o valor correto é gerado quando o cliente solicita o pagamento da comanda pelo QR Code da mesa.</p>
            <div className="mt-3 space-y-2">
              <Label htmlFor="establishment-pix-key">Chave Pix</Label>
              <Input id="establishment-pix-key" autoComplete="off" value={form.pix_key} onChange={(event) => setForm({ ...form, pix_key: event.target.value })} placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória" maxLength={77} />
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="establishment-pix-key-type">Tipo da chave</Label><Input id="establishment-pix-key-type" value={form.pix_key_type} onChange={(event) => setForm({ ...form, pix_key_type: event.target.value })} placeholder="Ex.: CNPJ" maxLength={40} /></div>
                <div className="space-y-1.5"><Label htmlFor="establishment-pix-name">Nome do recebedor</Label><Input id="establishment-pix-name" value={form.pix_receiver_name} onChange={(event) => setForm({ ...form, pix_receiver_name: event.target.value })} placeholder="Nome que aparecerá no Pix" maxLength={120} /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="establishment-pix-city">Cidade do recebedor</Label><Input id="establishment-pix-city" value={form.pix_receiver_city} onChange={(event) => setForm({ ...form, pix_receiver_city: event.target.value })} placeholder="Cidade" maxLength={80} /></div>
            </div>
            <div className="mt-3 flex flex-col gap-2 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <p className={`text-xs ${pixSettingsSaved && form.pix_key.trim() ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}`} role="status">
                {pixSettingsSaved ? (form.pix_key.trim() ? "Chave Pix salva neste estabelecimento." : "Cadastre uma chave Pix para habilitar o copia e cola.") : "Há alterações Pix que ainda não foram salvas."}
              </p>
              <Button type="button" size="sm" className="w-full sm:w-auto" onClick={save} disabled={saving || !form.pix_key.trim()}>
                {saving ? "Salvando…" : "Salvar configuração Pix"}
              </Button>
            </div>
          </section>
        </div>
      </div>

    </div>
  );
}
