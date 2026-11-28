import { LayoutDashboard, Store } from "lucide-react";

const portals = [
  {
    icon: Store,
    label: "Portal do restaurante",
    title: "A casa no controle",
    body: "Produtos, mesas, pedidos, PDV, caixa e pagamentos — com permissões por função e a assinatura sempre à vista.",
  },
  {
    icon: LayoutDashboard,
    label: "Portal central MesaOS",
    title: "O SaaS no controle",
    body: "Organizações, planos, assinaturas, cobranças e auditoria. Cada ação administrativa registrada.",
  },
];

export default function PortalStrip() {
  return (
    <section className="border-t border-border/70 bg-secondary/40">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 md:grid-cols-2">
        {portals.map((p) => (
          <div key={p.label} className="flex gap-4">
            <span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-foreground/15">
              <p.icon className="h-4 w-4 text-primary" />
            </span>
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{p.label}</p>
              <h3 className="mt-1.5 text-lg">{p.title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{p.body}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}