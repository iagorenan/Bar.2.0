import { modules } from "@/lib/marketing";
import { ArrowUpRight, BarChart3, Boxes, ChefHat, CircleDollarSign, ClipboardList, Users, Utensils } from "lucide-react";

const icons = [BarChart3, ClipboardList, Utensils, ChefHat, Boxes, CircleDollarSign, Users, ArrowUpRight];

export default function ModulesSection() {
  return (
    <section id="recursos" className="scroll-mt-20 border-t border-border/70 bg-card/50">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 md:py-24">
        <div className="max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.2em] text-primary">Um núcleo, não vários sistemas</p>
          <h2 className="mt-3 text-balance text-3xl leading-tight md:text-[2.6rem]">
            Todas as ferramentas para vender, produzir e gerenciar.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">Do atendimento ao financeiro, o MesaOS reúne operação, gestão, equipe, fiscal e assinaturas em uma plataforma preparada para crescer.</p>
        </div>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m, i) => {
            const Icon = icons[i % icons.length];
            return <article key={m.title} className="group min-h-56 bg-background p-6 transition-[background-color,box-shadow] hover:bg-card sm:p-7"><div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-xl border border-primary/10 bg-primary/10 text-primary transition-transform duration-200 group-hover:scale-105"><Icon className="h-5 w-5" aria-hidden="true" /></span><span className="num text-[10px] font-medium tracking-widest text-muted-foreground/55">0{i + 1}</span></div><h3 className="mt-5 text-lg font-semibold tracking-tight">{m.title}</h3><p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{m.body}</p></article>;
          })}
        </div>
      </div>
    </section>
  );
}
