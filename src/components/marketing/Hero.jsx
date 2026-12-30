import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowRight, ChefHat, ClipboardList, WalletCards } from "lucide-react";

const flow = [
  { icon: ClipboardList, area: "Salão e balcão", action: "O pedido entra no fluxo" },
  { icon: ChefHat, area: "Cozinha", action: "A produção acompanha o preparo" },
  { icon: WalletCards, area: "Caixa", action: "O consumo segue até o fechamento" },
];

export default function Hero() {
  return (
    <section id="produto" className="scroll-mt-20 border-b border-border bg-background">
      <div className="mx-auto grid w-full max-w-content items-center gap-12 px-page py-14 sm:py-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-primary">Gestão para bares e restaurantes</p>
          <h1 className="mt-5 text-balance font-display text-[2.5rem] font-semibold leading-[1.04] tracking-[-0.045em] sm:text-5xl lg:text-[3.7rem]">
            Toda a operação do seu estabelecimento. Em um só lugar.
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
            Gerencie vendas, pedidos, mesas, cozinha, delivery, estoque e financeiro em uma única plataforma.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/register"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Criar conta <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#recursos"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Conhecer o MesaOS <ArrowDownRight className="h-4 w-4 text-primary" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-7 text-sm text-muted-foreground">
            PDV, comandas, produção, delivery e gestão compartilham a mesma operação.
          </p>
        </div>

        <figure className="relative overflow-hidden rounded-2xl bg-sidebar p-5 text-sidebar-foreground sm:p-7 lg:p-8">
          <div className="flex items-start justify-between gap-4 border-b border-sidebar-border pb-5">
            <div>
              <p className="text-xs font-medium text-sidebar-primary">Fluxo operacional</p>
              <h2 className="mt-2 max-w-sm text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
                Do atendimento ao fechamento, sem perder o contexto.
              </h2>
            </div>
            <span className="mt-1 hidden rounded-md border border-sidebar-border px-2.5 py-1 text-[11px] text-sidebar-foreground/65 sm:inline-flex">
              Salão · cozinha · caixa
            </span>
          </div>
          <ol className="relative mt-2">
            {flow.map(({ icon: Icon, area, action }, index) => (
              <li key={area} className="relative grid grid-cols-[2.75rem_1fr] gap-4 py-5">
                {index < flow.length - 1 && <span className="absolute bottom-0 left-[1.35rem] top-[3.65rem] w-px bg-sidebar-border" aria-hidden="true" />}
                <span className="relative z-10 grid h-11 w-11 place-items-center rounded-xl border border-sidebar-border bg-sidebar-accent text-sidebar-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 self-center">
                  <p className="text-sm font-semibold">{area}</p>
                  <p className="mt-1 text-sm leading-relaxed text-sidebar-foreground/65">{action}</p>
                </div>
              </li>
            ))}
          </ol>
          <figcaption className="border-t border-sidebar-border pt-4 text-xs text-sidebar-foreground/55">
            Representação do fluxo entre os módulos do MesaOS.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
