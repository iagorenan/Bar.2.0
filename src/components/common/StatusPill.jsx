export default function StatusPill({ map, value, fallback }) {
  const entry = map?.[value];
  return (
    <span
      role="status"
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10.5px] font-medium leading-none ${
        entry?.tone || fallback || "border-border bg-muted text-muted-foreground"
      }`}
    >
      {entry?.label || value || "—"}
    </span>
  );
}