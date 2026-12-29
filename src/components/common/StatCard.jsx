export default function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <article className="group relative min-w-0 overflow-hidden rounded-xl border border-border/80 bg-card px-4 py-4 shadow-[var(--shadow-sm)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-[var(--shadow-md)] sm:px-5">
      <span className={`absolute inset-x-0 top-0 h-0.5 ${tone === "primary" ? "bg-primary" : "bg-transparent transition-colors group-hover:bg-primary/40"}`} aria-hidden="true" />
      <p className="text-xs font-medium tracking-wide text-muted-foreground">{label}</p>
      <p className={`num mt-3 font-display text-2xl font-semibold leading-none tracking-[-0.03em] sm:text-[1.8rem] ${tone === "primary" ? "text-primary" : "text-foreground"}`}>{value}</p>
      {hint && <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </article>
  );
}
