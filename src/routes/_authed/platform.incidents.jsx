import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Search } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { listSystemIncidents } from "@/lib/server/system-incidents";
import { formatDateTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, EmptyState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authed/platform/incidents")({
  component: PlatformIncidentsPage,
  head: () => ({ meta: [{ title: "Erros e falhas · Portal Central" }] }),
});

function PlatformIncidentsPage() {
  const [search, setSearch] = useState("");
  const fetchIncidents = useServerFn(listSystemIncidents);
  const { data: incidents = [], isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-incidents"],
    queryFn: () => fetchIncidents({ data: { scope: "platform" } }),
  });
  const visibleIncidents = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return incidents.filter((incident) => !term || `${incident.source || ""} ${incident.organization_id || ""} ${incident.message || ""}`.toLocaleLowerCase("pt-BR").includes(term));
  }, [incidents, search]);

  return (
    <div>
      <PageHeader
        eyebrow="Operação SaaS"
        title="Erros e falhas"
        description="Acompanhe incidentes registrados na plataforma e identifique a organização ou integração afetada."
        action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>}
      />
      {isError ? <ErrorState title="Não foi possível carregar os incidentes." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando incidentes…" /> : (
        <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-sm font-semibold">Incidentes registrados</h2><p className="mt-1 text-xs text-muted-foreground">{visibleIncidents.length} de {incidents.length} incidentes</p></div>
            <label className="relative min-w-0 sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar origem, organização ou erro" className="pl-9" aria-label="Buscar incidentes" /></label>
          </div>
          {visibleIncidents.length === 0 ? <EmptyState title={incidents.length ? "Nenhum incidente corresponde à busca" : "Nenhuma falha registrada"} description={incidents.length ? "Tente outro termo." : "Se ocorrer uma falha registrada, ela aparecerá aqui."} /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Data</th><th className="px-4 py-3 font-medium">Origem</th><th className="px-4 py-3 font-medium">Organização</th><th className="px-4 py-3 font-medium">Mensagem</th></tr></thead>
                <tbody className="divide-y divide-border/70">{visibleIncidents.map((incident) => <tr className="align-top transition-colors hover:bg-muted/25" key={incident.id}><td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{formatDateTime(incident.created_at || incident.created_date)}</td><td className="px-4 py-3 text-xs font-medium">{incident.source}</td><td className="max-w-48 break-words px-4 py-3 text-xs">{incident.organization_id || "—"}</td><td className="max-w-2xl whitespace-pre-wrap break-words px-4 py-3 text-xs text-muted-foreground">{incident.message}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
