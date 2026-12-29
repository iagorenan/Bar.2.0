import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { savePlatformPlan } from "@/lib/server/platform";
import { useServerFn } from "@tanstack/react-start";
import { brl, centsToInput, subscriptionLabel, toCents } from "@/lib/format";
import { MODULE_CATALOG } from "@/lib/server/module-catalog";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, EmptyState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/platform/plans")({
  component: PlansPage,
  head: () => ({ meta: [{ title: "Planos · MesaOS central" }] }),
});

const empty = {
  name: "",
  description: "",
  monthly: "",
  annual: "",
  trial_days: 14,
  establishment_limit: 1,
  user_limit: 3,
  device_limit: 1,
  features: "pos, tables, qr_menu",
  status: "active",
};

function PlansPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const savePlan = useServerFn(savePlatformPlan);

  const { data: plans = [], isPending, isError, error, refetch } = useQuery({
    queryKey: ["plans"],
    queryFn: () => mesaApi.entities.Plan.list({ sort: "sort_order" }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["plans"] });

  const startEdit = (plan) => {
    setEditing(plan);
    setForm({
      name: plan.name,
      description: plan.description || "",
      monthly: centsToInput(plan.monthly_price_cents),
      annual: centsToInput(plan.annual_price_cents),
      trial_days: plan.trial_days ?? 14,
      establishment_limit: plan.establishment_limit ?? 1,
       user_limit: plan.user_limit ?? 3,
       device_limit: plan.device_limit ?? 1,
       features: (plan.features || []).join(", "),
      status: plan.status || "active",
    });
    setOpen(true);
  };

  const toggleFeature = (key) => {
    const current = form.features.split(",").map((item) => item.trim()).filter(Boolean);
    setForm({ ...form, features: current.includes(key) ? current.filter((item) => item !== key).join(", ") : [...current, key].join(", ") });
  };

  const save = async () => {
    if (!form.name.trim()) return toast.error("Informe o nome do plano.");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description,
        monthly_price_cents: toCents(form.monthly),
        annual_price_cents: toCents(form.annual),
        trial_days: Number(form.trial_days) || 0,
        establishment_limit: Number(form.establishment_limit) || 1,
       user_limit: Number(form.user_limit) || 1,
         device_limit: Number(form.device_limit) || 1,
         features: form.features
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        status: form.status,
        sort_order: editing?.sort_order ?? plans.length,
      };
       await savePlan({ data: { id: editing?.id, plan: payload } });
      toast.success("Plano salvo.");
      setOpen(false);
      setEditing(null);
      setForm(empty);
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível salvar o plano.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Comercial"
        title="Planos"
        description="Preço, teste, limites e módulos ficam no banco — nenhuma regra de plano fica fixa no código."
        action={
          <Button
            className="rounded-full"
            onClick={() => {
              setEditing(null);
              setForm(empty);
              setOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Novo plano
          </Button>
        }
      />

      {isError ? <ErrorState title="Não foi possível carregar os planos." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando planos…" /> : plans.length === 0 ? <EmptyState title="Nenhum plano cadastrado" description="Crie um plano para começar a oferecer assinaturas aos clientes." action={<Button onClick={() => { setEditing(null); setForm(empty); setOpen(true); }}><Plus className="mr-2 h-4 w-4" />Criar primeiro plano</Button>} /> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <article key={plan.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-lg">{plan.name}</p>
                <p className="text-[11px] text-muted-foreground">{plan.description}</p>
              </div>
              <button onClick={() => startEdit(plan)} className="grid h-7 w-7 place-items-center rounded-full border border-border">
                <Pencil className="h-3 w-3" />
              </button>
            </div>
            <p className="num mt-3 text-xl">
              {brl(plan.monthly_price_cents)}
              <span className="text-[11px] text-muted-foreground">/mês</span>
            </p>
            {plan.annual_price_cents > 0 && (
              <p className="num text-[11px] text-muted-foreground">anual {brl(plan.annual_price_cents)}</p>
            )}
            <ul className="mt-3 space-y-1 text-[11.5px] text-muted-foreground">
              <li>{plan.trial_days ?? 14} dias de teste</li>
              <li>{plan.establishment_limit} estabelecimento(s)</li>
              <li>{plan.user_limit} usuários</li>
            </ul>
            <div className="mt-2 flex flex-wrap gap-1">
              {(plan.features || []).map((feature) => (
                <span key={feature} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-foreground/70">
                   {MODULE_CATALOG.find((module) => module.key === feature)?.name || feature}
                 </span>
              ))}
            </div>
            <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{plan.status === "archived" ? "arquivado" : "ativo"}</p>
          </article>
        ))}
      </div>
      }

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{editing ? "Editar plano" : "Novo plano"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Mensal (R$)</Label>
                <Input value={form.monthly} onChange={(e) => setForm({ ...form, monthly: e.target.value })} inputMode="decimal" />
              </div>
              <div className="space-y-1.5">
                <Label>Anual (R$)</Label>
                <Input value={form.annual} onChange={(e) => setForm({ ...form, annual: e.target.value })} inputMode="decimal" />
              </div>
              <div className="space-y-1.5">
                <Label>Dias de teste</Label>
                <Input type="number" value={form.trial_days} onChange={(e) => setForm({ ...form, trial_days: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Limite de estabelecimentos</Label>
                <Input type="number" value={form.establishment_limit} onChange={(e) => setForm({ ...form, establishment_limit: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Limite de usuários</Label>
                <Input type="number" value={form.user_limit} onChange={(e) => setForm({ ...form, user_limit: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Smart POS incluído</Label>
                <Input type="number" min="0" value={form.device_limit} onChange={(e) => setForm({ ...form, device_limit: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Situação</Label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
                >
                  <option value="active">ativo</option>
                  <option value="archived">arquivado</option>
                </select>
              </div>
            </div>
            <div className="space-y-3">
              <div><Label>Funcionalidades liberadas</Label><p className="text-xs text-muted-foreground">Ative ou desative cada módulo para este plano.</p></div>
              <div className="grid gap-2 sm:grid-cols-2">
                {MODULE_CATALOG.map((module) => {
                  const enabled = form.features.split(",").map((item) => item.trim()).includes(module.key);
                  return <button type="button" key={module.key} onClick={() => toggleFeature(module.key)} aria-pressed={enabled} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${enabled ? "border-primary/50 bg-primary/5" : "border-border bg-muted/20 opacity-70"}`}><span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border text-xs ${enabled ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}>{enabled ? "✓" : ""}</span><span><strong className="block text-sm">{module.name}</strong><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{module.description}</span><span className="mt-1 block text-[10px] uppercase tracking-wide text-muted-foreground">{module.group}</span></span></button>;
                })}
              </div>
            </div>
            <Button className="w-full rounded-full" onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar plano"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
