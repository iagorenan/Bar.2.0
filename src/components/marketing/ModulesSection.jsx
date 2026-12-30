import { Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, Boxes, ChefHat, CircleDollarSign, ClipboardList, Users, Utensils } from "lucide-react";
import { modules } from "@/lib/marketing";

const icons = [BarChart3, ClipboardList, Utensils, ChefHat, Boxes, CircleDollarSign, Users, ArrowRight];

export default function ModulesSection() {
  return (
    <section id="recursos" className="scroll-mt-20 border-t border-border bg-background">
      <div className="mx-auto w-full max-w-content px-page py-16 sm:py-20 lg:py-24">
        <div className="grid gap-5 lg:grid-cols-[0.7fr_1.3fr] lg:items-end">
          <div>
            <p className="text-sm font-medium text-primary">Recursos do MesaOS</p>
            <h2 className="mt-3 max-w-xl text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Ferramentas para atender, produzir e administrar.
            </h2>
          </div>
          <p className="max-w-2xl text-pretty text-base leading-7 text-muted-foreground lg:justify-self-end">
            Os módulos compartilham produtos, pedidos e informações da operação, conforme o plano e as permissões da equipe.
          </p>
        </div>

        <div className="mt-12 grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module, index) => {
            const Icon = icons[index % icons.length];
            return (
              <article key={module.title} className="border-t border-line-subtle py-5 sm:py-6">
                <div className="flex items-start gap-3.5">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-semibold tracking-tight">{module.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{module.body}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <Link to="/register" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Começar pelo MesaOS <ArrowRight className="h-4 w-4 text-primary" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
