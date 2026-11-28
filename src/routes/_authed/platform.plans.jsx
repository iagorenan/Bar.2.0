import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { brl, centsToInput, subscriptionLabel, toCents } from "@/lib/format";
import { MODULE_CATALOG } from "@/lib/server/modules";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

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
  features: "pos, tables, qr_menu",
  status: "active",
};

function PlansPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const { data: plans = [] } = useQuery({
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
      features: (plan.features || []).join(", "),
      status: plan.status || "active",
    });
    setOpen(true);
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
        features: form.features
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        status: form.status,
        sort_order: editing?.sort_order ?? plans.length,
      };
      if (editing) await mesaApi.entities.Plan.update(editing.id, payload);
      else await mesaApi.entities.Plan.create(payload);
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

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
                  {feature}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{plan.status === "archived" ? "arquivado" : "ativo"}</p>
          </article>
        ))}
      </div>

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
            <div className="space-y-1.5">
              <Label>Módulos (separados por vírgula)</Label>
              <Input value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} placeholder="pos, tables, qr_menu, delivery, reports, team" />
              <p className="text-[10.5px] text-muted-foreground">
                Use as chaves: {MODULE_CATALOG.map((module) => module.key).join(", ")}.
              </p>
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