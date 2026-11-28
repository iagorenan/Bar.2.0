export default function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className={`num mt-2 font-display text-2xl leading-none ${tone === "primary" ? "text-primary" : ""}`}>{value}</p>
      {hint && <p className="mt-1.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}