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
            return <div key={m.title} className="group bg-background p-7 transition-colors hover:bg-card"><div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span><span className="num text-[11px] text-muted-foreground/60">0{i + 1}</span></div><h3 className="mt-6 text-lg">{m.title}</h3><p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{m.body}</p><span className="mt-5 inline-block text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">Saiba mais →</span></div>;
          })}
        </div>
      </div>
    </section>
  );
}