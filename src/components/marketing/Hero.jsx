import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";

const sample = [
  { name: "Espeto de picanha", detail: "com farofa e vinagrete", price: "18,90" },
  { name: "Pão de alho na brasa", detail: "porção 4 un.", price: "12,00" },
  { name: "Chopp artesanal 500ml", detail: "Pilsen da casa", price: "16,00" },
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-[radial-gradient(circle_at_top_right,hsl(var(--primary)/0.12),transparent_38%),linear-gradient(180deg,hsl(var(--background)),hsl(var(--muted)/0.25))]">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-primary/10 blur-[110px]" />
      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.05fr_0.95fr] md:pb-28 md:pt-20">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/5 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-primary">
            Plataforma para restaurantes
          </span>
            <h1 className="mt-6 text-balance font-display text-[2.7rem] leading-[1.02] tracking-tight md:text-6xl">
            Gestão completa para restaurantes que querem crescer com controle.
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-[15px] leading-relaxed text-muted-foreground md:text-base">
            PDV, mesas, cardápio digital, cozinha, estoque, equipe, relatórios, fiscal e assinatura SaaS em uma única operação, com dados isolados por estabelecimento.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/login"
              className="group inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Ir para o sistema
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/15 px-6 py-3 text-sm text-foreground/80 transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              Começar agora
            </Link>
            <a
              href="#planos"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/15 px-6 py-3 text-sm text-foreground/80 transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              Ver planos
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            {["Teste de 14 dias", "Sem fidelidade", "Suporte em português"].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-primary" /> {t}
              </span>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-sm">
          <div className="relative rounded-[2.2rem] border border-foreground/10 bg-card p-2.5 shadow-[0_40px_90px_-50px_rgba(40,24,14,0.55)]">
            <div className="overflow-hidden rounded-[1.8rem] bg-background">
              <div className="border-b border-border px-5 pb-4 pt-6">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Mesa 07</p>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">prévia</span>
                </div>
                <p className="mt-1 font-display text-xl">Comanda #A214</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Consumo parcial · 3 itens</p>
              </div>
              <div className="divide-y divide-border/70">
                {sample.map((item) => (
                  <div key={item.name} className="flex items-start justify-between gap-3 px-5 py-3.5">
                    <div>
                      <p className="text-[13px] font-medium leading-tight">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground">{item.detail}</p>
                    </div>
                    <p className="num text-[13px] text-foreground/80">R$ {item.price}</p>
                  </div>
                ))}
              </div>
              <div className="px-5 pb-5 pt-4">
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Total</span>
                  <span className="num font-display text-lg">R$ 46,90</span>
                </div>
                <div className="mt-3 rounded-xl bg-foreground px-4 py-2.5 text-center text-[12px] text-background">
                  Enviar pedido para a cozinha
                </div>
              </div>
            </div>
          </div>

          <div className="absolute -bottom-6 -left-4 w-[210px] rounded-2xl border border-foreground/10 bg-card/95 p-3.5 shadow-[0_20px_50px_-30px_rgba(40,24,14,0.5)] backdrop-blur">
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Delivery</p>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <p className="mt-1.5 text-[13px] font-medium">Pedido #1042</p>
            <div className="mt-2 flex gap-1">
              {[1, 1, 1, 0].map((on, i) => (
                <span key={i} className={`h-1 flex-1 rounded-full ${on ? "bg-primary" : "bg-border"}`} />
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Em produção · 2 itens</p>
          </div>
        </div>
      </div>
    </section>
  );
}