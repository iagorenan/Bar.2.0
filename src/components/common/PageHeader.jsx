export default function PageHeader({ eyebrow, title, description, action }) {
  return (
    <header className="relative mb-7 flex min-w-0 flex-col gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0">
        {eyebrow && <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>}
        <h1 className="text-balance font-display text-2xl font-semibold leading-tight tracking-[-0.035em] text-foreground sm:text-3xl">{title}</h1>
        {description && <p className="mt-2.5 max-w-[68ch] text-pretty text-sm leading-relaxed text-muted-foreground sm:text-[0.925rem]">{description}</p>}
      </div>
      {action && <div className="flex min-w-0 flex-wrap items-center gap-2 sm:max-w-[48%] sm:shrink-0 sm:justify-end">{action}</div>}
    </header>
  );
}
