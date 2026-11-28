import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { provisionWorkspace } from "@/lib/server/workspace";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Onboarding() {
  const provision = useServerFn(provisionWorkspace);
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState({ organizationName: "", document: "", establishmentName: "", city: "", planId: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    mesaApi.entities.Plan.list({ sort: "sort_order" }).then((list) => {
      const active = list.filter((p) => p.status !== "archived");
      setPlans(active);
      if (active[0]) setForm((f) => ({ ...f, planId: active[0].id }));
    });
  }, []);

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await provision({ data: form });
      toast.success("Restaurante criado. Bem-vindo ao MesaOS.");
      window.location.href = "/app/dashboard";
    } catch (err) {
      setError(err?.message || "Não foi possível criar o restaurante.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background px-5 py-14">
      <div className="mx-auto w-full max-w-2xl">
        <p className="text-[11px] uppercase tracking-[0.2em] text-primary">Primeiro acesso</p>
        <h1 className="mt-3 text-3xl leading-tight md:text-4xl">Vamos configurar sua casa.</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
          Criamos sua organização, seu estabelecimento e sua assinatura de teste. Depois você cadastra o cardápio e
          imprime o QR Code das mesas.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl border border-border bg-card p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="organizationName">Nome da empresa</Label>
              <Input id="organizationName" value={form.organizationName} onChange={set("organizationName")} placeholder="Espetinho do Zé Ltda" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="document">CNPJ ou CPF</Label>
              <Input id="document" value={form.document} onChange={set("document")} placeholder="00.000.000/0001-00" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="establishmentName">Nome do restaurante</Label>
              <Input id="establishmentName" value={form.establishmentName} onChange={set("establishmentName")} placeholder="Espetinho do Zé" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">Cidade</Label>
              <Input id="city" value={form.city} onChange={set("city")} placeholder="São Paulo" />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Plano inicial</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {plans.map((plan) => (
                <button
                  type="button"
                  key={plan.id}
                  onClick={() => setForm((f) => ({ ...f, planId: plan.id }))}
                  className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                    form.planId === plan.id ? "border-primary bg-primary/5" : "border-border hover:border-foreground/25"
                  }`}
                >
                  <p className="text-[13px] font-medium">{plan.name}</p>
                  <p className="num text-[12px] text-muted-foreground">{brl(plan.monthly_price_cents)}/mês</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">{plan.trial_days ?? 14} dias de teste</p>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-[12px] text-destructive">{error}</p>}

          <Button type="submit" disabled={saving} className="w-full rounded-full">
            {saving ? "Criando…" : "Criar restaurante e começar"}
          </Button>
        </form>
      </div>
    </div>
  );
}