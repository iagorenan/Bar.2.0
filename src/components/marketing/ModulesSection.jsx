import { modules } from "@/lib/marketing";

export default function ModulesSection() {
  return (
    <section id="recursos" className="border-t border-border/70 bg-card/50">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 md:py-24">
        <div className="max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.2em] text-primary">Um núcleo, não vários sistemas</p>
          <h2 className="mt-3 text-3xl leading-tight md:text-[2.6rem]">
            Tudo o que a operação usa, escrito uma vez.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
            O salão, o delivery e o QR Code não têm cadastros paralelos: compartilham o mesmo catálogo, o mesmo
            estoque e o mesmo núcleo de pedidos.
          </p>
        </div>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m, i) => (
            <div key={m.title} className="group bg-background p-7 transition-colors hover:bg-card">
              <span className="num text-[11px] text-primary/70">0{i + 1}</span>
              <h3 className="mt-3 text-lg">{m.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{m.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}