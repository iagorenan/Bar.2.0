import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { marketingPlans } from "@/lib/marketing";

export default function PlansSection() {
  return (
    <section id="planos" className="border-t border-border/70 bg-card/50">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] uppercase tracking-[0.2em] text-primary">Assinatura</p>
          <h2 className="mt-3 text-3xl leading-tight md:text-[2.6rem]">Um plano para cada tamanho de casa.</h2>
          <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
            Todos os planos incluem catálogo único, comandas e suporte em português. Você muda de plano quando a
            operação pedir.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {marketingPlans.map((p) => (
            <article
              key={p.name}
              className={`relative flex flex-col rounded-2xl border p-7 ${
                p.highlight
                  ? "border-primary/40 bg-foreground text-background shadow-[0_30px_70px_-45px_rgba(40,24,14,0.8)]"
                  : "border-border bg-background"
              }`}
            >
              {p.highlight && (
                <span className="absolute -top-3 left-7 rounded-full bg-primary px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-primary-foreground">
                  Mais escolhido
                </span>
              )}
              <h3 className={`text-lg ${p.highlight ? "text-background" : ""}`}>{p.name}</h3>
              <p className={`mt-1.5 text-[12.5px] leading-relaxed ${p.highlight ? "text-background/60" : "text-muted-foreground"}`}>
                {p.tagline}
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="num font-display text-3xl tracking-tight">{p.price}</span>
                <span className={`text-xs ${p.highlight ? "text-background/60" : "text-muted-foreground"}`}>{p.period}</span>
              </div>
              <p className={`mt-1 text-[11px] uppercase tracking-[0.14em] ${p.highlight ? "text-background/50" : "text-muted-foreground"}`}>
                {p.establishments}
              </p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {p.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[13px]">
                    <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${p.highlight ? "text-primary" : "text-primary"}`} />
                    <span className={p.highlight ? "text-background/85" : "text-foreground/75"}>{item}</span>
                  </li>
                ))}
              </ul>
              <Link
                to="/register"
                className={`mt-7 rounded-full px-4 py-2.5 text-center text-[13px] font-medium transition-opacity hover:opacity-90 ${
                  p.highlight ? "bg-primary text-primary-foreground" : "border border-foreground/15 text-foreground"
                }`}
              >
                Começar com {p.name}
              </Link>
            </article>
          ))}
        </div>
        <p className="mt-8 text-center text-[11px] text-muted-foreground">
          Valores ilustrativos, configuráveis no painel central do MesaOS.
        </p>
      </div>
    </section>
  );
}