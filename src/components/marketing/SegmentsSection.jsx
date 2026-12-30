const segments = [
  "Bares",
  "Restaurantes",
  "Lanchonetes",
  "Espetinhos",
  "Hamburguerias",
  "Pizzarias",
  "Delivery",
];

export default function SegmentsSection() {
  return (
    <section id="segmentos" className="scroll-mt-20 border-t border-border bg-surface-subtle">
      <div className="mx-auto grid w-full max-w-content gap-8 px-page py-14 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:py-20">
        <div>
          <p className="text-sm font-medium text-primary">Para diferentes formatos de atendimento</p>
          <h2 className="mt-3 max-w-lg text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            A rotina muda. A operação continua conectada.
          </h2>
        </div>
        <ul aria-label="Estabelecimentos atendidos" className="flex flex-wrap gap-2.5">
          {segments.map((segment) => (
            <li key={segment} className="rounded-lg border border-line-subtle bg-background px-4 py-3 text-sm font-medium text-foreground">
              {segment}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
