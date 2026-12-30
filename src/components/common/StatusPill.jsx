export default function StatusPill({ map, value, fallback }) {
  const entry = map?.[value];
  return (
    <span
      role="status"
      className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium leading-none ${
        entry?.tone || fallback || "border-border bg-muted text-muted-foreground"
      }`}
    >
      {entry?.label || value || "—"}
    </span>
  );
}
