import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, RefreshCw, Sparkles } from "lucide-react";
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
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-primary/[0.06] to-transparent" />
      <div className="relative mx-auto w-full max-w-6xl px-5 py-20 sm:px-6 md:py-28">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-primary"><Sparkles className="h-3.5 w-3.5" />Planos simples e transparentes</span>
          <h2 className="mt-5 text-balance text-4xl leading-[1.04] tracking-tight md:text-6xl">Escolha o ritmo da sua operação.</h2>
          <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">Comece pequeno, cresça sem trocar de sistema e habilite novos módulos conforme o restaurante evolui.</p>
          <div className="mt-7 inline-flex rounded-full border border-border bg-background p-1 shadow-sm" aria-label="Periodicidade dos planos">
            <button type="button" onClick={() => setAnnual(false)} aria-pressed={!annual} className={`rounded-full px-4 py-2 text-xs font-medium ${!annual ? "bg-foreground text-background" : "text-muted-foreground"}`}>Mensal</button>
            <button type="button" onClick={() => setAnnual(true)} aria-pressed={annual} className={`rounded-full px-4 py-2 text-xs font-medium ${annual ? "bg-foreground text-background" : "text-muted-foreground"}`}>Anual <span className="ml-1 text-primary">economize</span></button>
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
            {plans.map((plan, index) => {
              const highlighted = index === Math.min(1, plans.length - 1);
              const price = annual ? plan.annual_price_cents : plan.monthly_price_cents;
              return (
                <article key={plan.id} className={`relative flex min-w-0 flex-col rounded-3xl border p-6 transition-transform duration-200 hover:-translate-y-1 sm:p-7 ${highlighted ? "border-primary/50 bg-foreground text-background shadow-2xl shadow-primary/10" : "border-border bg-background shadow-sm"}`}>
                  {highlighted && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">Mais escolhido</span>}
                  <h3 className="font-display text-2xl">{plan.name}</h3>
                  <p className={`mt-2 min-h-10 text-sm leading-relaxed ${highlighted ? "text-background/65" : "text-muted-foreground"}`}>{plan.description}</p>
                  <div className="mt-7 flex min-w-0 flex-wrap items-end gap-x-1"><span className="num text-4xl font-semibold tracking-tight">{brl(price)}</span><span className="mb-1 text-xs opacity-60">/{annual ? "ano" : "mês"}</span></div>
                  {annual && <p className={`mt-1 text-xs ${highlighted ? "text-background/60" : "text-muted-foreground"}`}>Cobrança anual</p>}
                  <Link to="/register" className={`mt-7 inline-flex h-11 items-center justify-center rounded-full text-sm font-semibold transition-transform hover:-translate-y-0.5 ${highlighted ? "bg-primary text-primary-foreground" : "bg-foreground text-background"}`}>Começar agora</Link>
                  <div className={`my-7 h-px ${highlighted ? "bg-background/15" : "bg-border"}`} />
                  <ul className={`space-y-3 text-sm ${highlighted ? "text-background/80" : "text-muted-foreground"}`}>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{plan.trial_days ?? 14} dias para testar</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{plan.establishment_limit} estabelecimento(s)</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Até {plan.user_limit} usuários</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{plan.device_limit ?? 1} Smart POS incluído(s)</li>
                  </ul>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-7">{(plan.features || []).map((feature) => <span key={feature} className={`rounded-full px-2.5 py-1 text-[10px] ${highlighted ? "bg-background/10 text-background/70" : "bg-secondary text-foreground/65"}`}>{MODULE_CATALOG.find((module) => module.key === feature)?.name || feature}</span>)}</div>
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
