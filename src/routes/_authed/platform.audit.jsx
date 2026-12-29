import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Search } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, EmptyState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authed/platform/audit")({
  component: AuditPage,
  head: () => ({ meta: [{ title: "Auditoria · MesaOS central" }] }),
});

function AuditPage() {
  const [search, setSearch] = useState("");
  const { data: logs = [], isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-audit"],
    queryFn: () => mesaApi.entities.PlatformAuditLog.list({ sort: "-created_date", limit: 200 }),
  });
  const visibleLogs = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return logs.filter((log) => !term || `${log.action || ""} ${log.actor_email || ""} ${log.actor_id || ""} ${log.metadata || ""}`.toLocaleLowerCase("pt-BR").includes(term));
  }, [logs, search]);

  return (
    <div>
      <PageHeader
        eyebrow="Governança"
        title="Auditoria"
        description="Consulte as ações administrativas feitas sobre as contas e os dados dos clientes."
        action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>}
      />

      {isError ? <ErrorState title="Não foi possível carregar a auditoria." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando registros de auditoria…" /> : (
        <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-sm font-semibold">Atividade administrativa</h2><p className="mt-1 text-xs text-muted-foreground">{visibleLogs.length} de {logs.length} registros recentes</p></div>
            <label className="relative min-w-0 sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar ação, autor ou detalhe" className="pl-9" aria-label="Buscar na auditoria" /></label>
          </div>
          {visibleLogs.length === 0 ? <EmptyState title={logs.length ? "Nenhuma ação corresponde à busca" : "Nenhuma ação registrada"} description={logs.length ? "Tente outro termo." : "As alterações administrativas aparecerão aqui."} /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Quando</th><th className="px-4 py-3 font-medium">Ação</th><th className="px-4 py-3 font-medium">Autor</th><th className="px-4 py-3 font-medium">Detalhes</th></tr></thead>
                <tbody className="divide-y divide-border/70">{visibleLogs.map((log) => <tr key={log.id} className="align-top transition-colors hover:bg-muted/25"><td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{formatDateTime(log.created_date)}</td><td className="px-4 py-3 text-xs font-medium">{log.action}</td><td className="max-w-56 break-words px-4 py-3 text-xs text-muted-foreground">{log.actor_email || log.actor_id}</td><td className="max-w-xl whitespace-pre-wrap break-words px-4 py-3 text-xs text-muted-foreground">{log.metadata || "—"}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
