import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, RefreshCw } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { mesaApi } from "@/lib/client";
import { MODULE_CATALOG } from "@/lib/server/module-catalog";
import { brl } from "@/lib/format";

export default function PlansSection() {
  const [annual, setAnnual] = useState(false);
  const { data: plans = [], isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => mesaApi.entities.Plan.filter({ status: "active" }, { sort: "sort_order", limit: 100 }),
    staleTime: 60_000,
  });

  return (
    <section id="planos" className="relative scroll-mt-20 overflow-hidden border-t border-border/70 bg-card/40">
      <div className="relative mx-auto w-full max-w-content px-page py-16 sm:py-20 lg:py-24">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-primary">Planos MesaOS</p>
            <h2 className="mt-3 text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Escolha os recursos para a sua operação.</h2>
            <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-muted-foreground">Valores, limites e funcionalidades vêm dos planos ativos configurados no sistema.</p>
          </div>
          <div className="inline-flex w-fit rounded-lg border border-border bg-background p-1" aria-label="Periodicidade dos planos">
            <button type="button" onClick={() => setAnnual(false)} aria-pressed={!annual} className={`rounded-md px-4 py-2 text-sm font-medium ${!annual ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>Mensal</button>
            <button type="button" onClick={() => setAnnual(true)} aria-pressed={annual} className={`rounded-md px-4 py-2 text-sm font-medium ${annual ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>Anual</button>
          </div>
        </div>

        {isLoading ? <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Carregando planos">{[1, 2, 3].map((item) => <div key={item} className="h-[420px] animate-pulse rounded-3xl border border-border bg-card" />)}</div> : isError ? (
          <div role="alert" className="mx-auto mt-12 max-w-xl rounded-2xl border border-border bg-background p-6 text-center">
            <p className="font-medium">Não foi possível carregar os planos.</p><p className="mt-2 break-words text-sm text-muted-foreground">{error?.message || "Tente novamente em instantes."}</p>
            <Button type="button" variant="outline" className="mt-4" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Tentar novamente</Button>
          </div>
        ) : plans.length === 0 ? (
          <div className="mx-auto mt-12 max-w-xl rounded-2xl border border-border bg-background p-8 text-center"><p className="font-medium">Nenhum plano está disponível para contratação no momento.</p><p className="mt-2 text-sm text-muted-foreground">Fale com a equipe MesaOS para conhecer as opções.</p><Link to="/register" className="mt-4 inline-flex text-sm font-medium text-primary hover:underline">Criar conta</Link></div>
        ) : (
          <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const price = annual ? plan.annual_price_cents : plan.monthly_price_cents;
              return (
                <article key={plan.id} className="flex min-w-0 flex-col rounded-xl border border-border bg-background p-5 sm:p-6">
                  <h3 className="font-display text-2xl">{plan.name}</h3>
                  <p className="mt-2 min-h-10 text-sm leading-relaxed text-muted-foreground">{plan.description}</p>
                  <div className="mt-7 flex min-w-0 flex-wrap items-end gap-x-1"><span className="num text-4xl font-semibold tracking-tight">{brl(price)}</span><span className="mb-1 text-xs opacity-60">/{annual ? "ano" : "mês"}</span></div>
                  {annual && <p className="mt-1 text-xs text-muted-foreground">Cobrança anual</p>}
                  <Link to="/register" className="mt-7 inline-flex h-11 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Criar conta</Link>
                  <div className="my-6 h-px bg-line-subtle" />
                  <ul className="space-y-3 text-sm text-muted-foreground">
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{plan.trial_days ?? 14} dias para testar</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{plan.establishment_limit} estabelecimento(s)</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Até {plan.user_limit} usuários</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{plan.device_limit ?? 1} Smart POS incluído(s)</li>
                  </ul>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-7">{(plan.features || []).map((feature) => <span key={feature} className="rounded-md bg-secondary px-2.5 py-1 text-[11px] text-foreground/75">{MODULE_CATALOG.find((module) => module.key === feature)?.name || feature}</span>)}</div>
                </article>
              );
            })}
          </div>
        )}
        <p className="mt-8 text-center text-xs text-muted-foreground">Valores e funcionalidades carregados dos planos ativos do MesaOS.</p>
      </div>
    </section>
  );
}
