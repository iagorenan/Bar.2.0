export default function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="text-[10px] uppercase tracking-[0.2em] text-primary">{eyebrow}</p>}
        <h1 className="mt-1.5 font-display text-[1.65rem] leading-tight tracking-tight md:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}