import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listSystemIncidents } from "@/lib/server/system-incidents";
import { formatDateTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";

export const Route = createFileRoute("/_authed/app/settings_/incidents")({ component: IncidentsPage, head: () => ({ meta: [{ title: "Erros e falhas · MesaOS" }] }) });

function IncidentsPage() {
  const fetchIncidents = useServerFn(listSystemIncidents);
  const { data: incidents = [], isLoading } = useQuery({ queryKey: ["organization-incidents"], queryFn: () => fetchIncidents({ data: { scope: "organization" } }) });
  return <div><PageHeader eyebrow="Configurações" title="Erros e falhas" description="Acompanhe falhas recentes do seu estabelecimento, sem exposição de dados sensíveis." />{isLoading ? <p className="text-sm text-muted-foreground">Carregando incidentes…</p> : <section className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">{incidents.length === 0 ? <p className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhuma falha registrada.</p> : incidents.map((incident) => <article className="px-5 py-4" key={incident.id}><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{incident.source}</strong><span className="text-xs text-muted-foreground">{formatDateTime(incident.created_at || incident.created_date)}</span></div><p className="mt-1 text-sm text-muted-foreground">{incident.message}</p>{incident.path && <p className="mt-1 text-xs text-muted-foreground">{incident.path}</p>}</article>)}</section>}</div>;
}
