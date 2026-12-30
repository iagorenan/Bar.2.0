export default function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <article className={`min-w-0 rounded-lg border border-line-subtle bg-card px-4 py-4 sm:px-5 ${tone === "primary" ? "border-l-2 border-l-primary" : ""}`}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={`num mt-2.5 font-display text-2xl font-semibold leading-none tracking-[-0.03em] sm:text-[1.8rem] ${tone === "primary" ? "text-primary" : "text-foreground"}`}>{value}</p>
      {hint && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </article>
  );
}
