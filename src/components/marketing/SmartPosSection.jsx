const providers = [
  ["Caixa", "DX8000 · P2", "Homologado Caixa"],
  ["Cielo", "L300, N950, LIO On (V3), DX8000, L400", "Homologado Cielo"],
  ["Stone", "Positivo (L400, L300), APOS A8, P2, T8", "Homologado Stone"],
  ["Clover", "FLEX, MINI", "Homologado Clover"],
  ["Rede", "L400", "Homologado Rede"],
  ["Fiserv", "DX8000, P2", "Homologado Fiserv"],
  ["PagSeguro", "GPOS780, P2, PAX A930, PAX A50, PAX SK800", "Homologado PagSeguro"],
  ["GetNet", "APOS A8, N910, P2, P3, DX8000", "Homologado GetNet"],
  ["Cappta", "P2, L300, PAX (D150, D180, A920, A910, A77, A920Pro)", "Homologado Cappta"],
  ["Vero", "P2, L300, A11, N950 e N950K", "Homologado Vero"],
  ["Sicoob/Sipag", "P2, DX8000, X990", "Homologado Sicoob/Sipag"],
  ["Mercado Pago", "Point Smart", "Homologado Mercado Pago"],
  ["Sicredi", "DX8000, P2", "Homologado Sicredi"],
  ["Bin", "DX8000, P2", "Homologado Bin"],
  ["Interpag", "N910", "Homologado Interpag"],
  ["Adiq", "P2, L300, PAX (D150, D180, A920, A910, A77, A920Pro)", "Homologado Adiq"],
  ["Pinbank", "PAX (A910, A920), P2", "Homologado Pinbank"],
  ["PicPay", "Em homologação", "Em homologação"],
  ["Dock", "Em homologação", "Em homologação"],
  ["BRB", "Em homologação", "Em homologação"],
  ["C6", "Em homologação", "Em homologação"],
];

export default function SmartPosSection() {
  return <section id="smartpos" className="border-t border-border/70 bg-background"><div className="mx-auto w-full max-w-6xl px-5 py-20 md:py-28"><div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:items-end"><div><p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">ConnectTEF</p><h2 className="mt-4 text-balance text-3xl leading-tight md:text-5xl">Conecte-se aos principais Smart POS e adquirentes do mercado.</h2></div><p className="max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">Uma única integração com o ConnectTEF para operar com diferentes adquirentes, sem novos desenvolvimentos no seu PDV ou ERP.</p></div><div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{providers.map(([name, devices, status]) => <article key={name} className="group rounded-2xl border border-border/80 bg-card p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-foreground text-sm font-bold text-background">{name.slice(0, 2).toUpperCase()}</div><div><h3 className="font-semibold">{name}</h3><p className="text-[11px] text-muted-foreground">{status}</p></div></div><p className="mt-5 text-sm leading-relaxed text-muted-foreground">{devices}</p>{name === "Caixa" && <span className="mt-3 inline-block text-xs font-semibold text-primary">Cartão Gás do Povo</span>}</article>)}</div><p className="mt-7 text-center text-xs text-muted-foreground">A disponibilidade pode variar conforme homologação, adquirente e modelo de terminal.</p></div></section>;
}
