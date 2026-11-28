export default function StatusPill({ map, value, fallback }) {
  const entry = map?.[value];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
        entry?.tone || fallback || "border-border bg-muted text-muted-foreground"
      }`}
    >
      {entry?.label || value || "—"}
    </span>
  );
}