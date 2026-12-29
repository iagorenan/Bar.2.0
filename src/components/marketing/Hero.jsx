import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, Check, Clock3, ShoppingBag, TrendingUp } from "lucide-react";

const orders = [
  { id: "#1048", name: "Mesa 07 · 3 itens", time: "há 2 min", status: "Na cozinha", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  { id: "#1047", name: "Delivery · 2 itens", time: "há 5 min", status: "Em preparo", tone: "bg-primary/10 text-primary" },
  { id: "#1046", name: "Balcão · 1 item", time: "há 8 min", status: "Pronto", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
];

export default function Hero() {
  return (
    <section className="relative isolate overflow-hidden border-b border-border/70 bg-[radial-gradient(ellipse_at_82%_12%,hsl(var(--primary)/0.11),transparent_35%),linear-gradient(180deg,hsl(var(--background)),hsl(var(--muted)/0.42))]">
      <div className="pointer-events-none absolute -right-32 top-16 h-96 w-96 rounded-full bg-primary/[0.07] blur-[100px]" />
      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-5 pb-16 pt-12 sm:px-6 md:gap-14 md:pb-24 md:pt-20 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Gestão para restaurantes
          </span>
          <h1 className="mt-6 text-balance font-display text-[2.65rem] font-semibold leading-[1.04] tracking-[-0.045em] sm:text-5xl lg:text-[3.65rem]">
            Sua operação inteira, sob controle.
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-[15px] leading-7 text-muted-foreground sm:text-base">
            Do primeiro pedido ao fechamento do caixa: organize salão, cozinha, delivery, estoque e equipe em um só sistema.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/register" className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              Começar agora <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a href="#recursos" className="inline-flex min-h-12 items-center rounded-full border border-border bg-background/70 px-6 text-sm font-medium text-foreground transition-colors hover:border-primary/35 hover:bg-card">
              Conhecer recursos
            </a>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2.5 text-xs text-muted-foreground">
            {["Teste de 14 dias", "Sem fidelidade", "Suporte em português"].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-primary" />{item}</span>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[42rem] lg:ml-auto">
          <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_32px_90px_-40px_hsl(var(--foreground)/0.32)] sm:rounded-[1.6rem]">
            <div className="flex items-center justify-between border-b border-border/80 px-4 py-3.5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary/10 text-primary"><Activity className="h-4 w-4" /></span>
                <div><p className="text-xs font-semibold">Visão geral</p><p className="mt-0.5 text-[10px] text-muted-foreground">Quarta-feira, operação aberta</p></div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Ao vivo</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 p-3.5 sm:gap-3 sm:p-5">
              <div className="rounded-xl border border-border/70 bg-background p-3 sm:p-4">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">Vendas hoje</p><p className="num mt-2 text-base font-semibold tracking-tight sm:text-xl">R$ 2.480</p>
                <p className="mt-1 hidden items-center gap-1 text-[10px] text-emerald-700 sm:flex dark:text-emerald-300"><TrendingUp className="h-3 w-3" /> 12% esta semana</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background p-3 sm:p-4">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">Pedidos</p><p className="num mt-2 text-base font-semibold tracking-tight sm:text-xl">38</p>
                <p className="mt-1 hidden text-[10px] text-muted-foreground sm:block">em todos os canais</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background p-3 sm:p-4">
                <p className="text-[10px] text-muted-foreground sm:text-[11px]">Tempo médio</p><p className="num mt-2 text-base font-semibold tracking-tight sm:text-xl">18 min</p>
                <p className="mt-1 hidden text-[10px] text-muted-foreground sm:block">da cozinha à entrega</p>
              </div>
            </div>

            <div className="px-3.5 pb-3.5 sm:px-5 sm:pb-5">
              <div className="overflow-hidden rounded-xl border border-border/80">
                <div className="flex items-center justify-between bg-muted/55 px-3.5 py-3 sm:px-4">
                  <div className="flex items-center gap-2"><ShoppingBag className="h-3.5 w-3.5 text-primary" /><p className="text-xs font-semibold">Pedidos recentes</p></div>
                  <span className="text-[10px] text-muted-foreground">Ver operação</span>
                </div>
                <div className="divide-y divide-border/70">
                  {orders.map((order) => (
                    <div key={order.id} className="flex min-w-0 items-center gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-4">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-[10px] font-semibold text-secondary-foreground">{order.id.slice(1)}</span>
                      <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{order.name}</p><p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="h-3 w-3" />{order.time}</p></div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-medium sm:text-[10px] ${order.tone}`}>{order.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="pointer-events-none absolute -bottom-5 -right-2 hidden rounded-xl border border-border/80 bg-card px-4 py-3 shadow-lg sm:block lg:-right-5">
            <p className="text-[10px] text-muted-foreground">Tudo conectado</p><p className="mt-1 text-xs font-semibold">Salão · Cozinha · Delivery</p>
          </div>
        </div>
      </div>
    </section>
  );
}
