import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listSystemIncidents } from "@/lib/server/system-incidents";
import { formatDateTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";

export const Route = createFileRoute("/_authed/platform/incidents")({ component: PlatformIncidentsPage, head: () => ({ meta: [{ title: "Erros e falhas · Portal Central" }] }) });

function PlatformIncidentsPage() {
  const fetchIncidents = useServerFn(listSystemIncidents);
  const { data: incidents = [], isLoading } = useQuery({ queryKey: ["platform-incidents"], queryFn: () => fetchIncidents({ data: { scope: "platform" } }) });
  return <div><PageHeader eyebrow="Operação SaaS" title="Erros e falhas" description="Visão centralizada dos incidentes registrados em todas as organizações." />{isLoading ? <p className="text-sm text-muted-foreground">Carregando incidentes…</p> : <section className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground"><th className="px-4 py-3">Data</th><th className="px-4 py-3">Origem</th><th className="px-4 py-3">Organização</th><th className="px-4 py-3">Mensagem</th></tr></thead><tbody>{incidents.map((incident) => <tr className="border-b border-border/70" key={incident.id}><td className="px-4 py-3 text-muted-foreground">{formatDateTime(incident.created_at || incident.created_date)}</td><td className="px-4 py-3">{incident.source}</td><td className="px-4 py-3">{incident.organization_id || "—"}</td><td className="px-4 py-3">{incident.message}</td></tr>)}{incidents.length === 0 && <tr><td className="px-4 py-12 text-center text-muted-foreground" colSpan="4">Nenhuma falha registrada.</td></tr>}</tbody></table></section>}</div>;
}
