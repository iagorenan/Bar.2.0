export default function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <article className="group rounded-2xl border border-border/80 bg-card px-5 py-5 shadow-sm transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className={`num mt-3 font-display text-2xl leading-none tracking-tight ${tone === "primary" ? "text-primary" : "text-foreground"}`}>{value}</p>
      {hint && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </article>
  );
}