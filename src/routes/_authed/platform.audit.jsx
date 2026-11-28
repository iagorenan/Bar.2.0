import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";

export const Route = createFileRoute("/_authed/platform/audit")({
  component: AuditPage,
  head: () => ({ meta: [{ title: "Auditoria · MesaOS central" }] }),
});

function AuditPage() {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["platform-audit"],
    queryFn: () => mesaApi.entities.PlatformAuditLog.list({ sort: "-created_date", limit: 200 }),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Governança"
        title="Auditoria"
        description="Registro imutável de tudo o que a equipe do MesaOS faz sobre os dados dos clientes."
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <th className="px-4 py-2.5 font-normal">Quando</th>
                <th className="px-4 py-2.5 font-normal">Ação</th>
                <th className="px-4 py-2.5 font-normal">Autor</th>
                <th className="px-4 py-2.5 font-normal">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {logs.map((log) => (
                <tr key={log.id} className="text-[12.5px]">
                  <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(log.created_date)}</td>
                  <td className="px-4 py-2.5 font-medium">{log.action}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{log.actor_email || log.actor_id}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{log.metadata || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {isLoading ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">Carregando…</p>
        ) : logs.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">Nenhuma ação registrada ainda.</p>
        ) : null}
      </div>
    </div>
  );
}