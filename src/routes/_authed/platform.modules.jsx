import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Blocks } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { MODULE_CATALOG } from "@/lib/server/module-catalog";
import { setOrganizationModule } from "@/lib/server/modules";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { formatDateTime, brl } from "@/lib/format";

export const Route = createFileRoute("/_authed/platform/modules")({
  component: PlatformModulesPage,
  head: () => ({ meta: [{ title: "Módulos · MesaOS central" }] }),
});

const statusLabel = { active: "Liberado", paused: "Pausado", revoked: "Revogado" };

function PlatformModulesPage() {
  const queryClient = useQueryClient();
  const updateModule = useServerFn(setOrganizationModule);
  const { data, isPending } = useQuery({
    queryKey: ["platform-modules"],
    queryFn: async () => {
      const [organizations, access] = await Promise.all([
        mesaApi.entities.Organization.list({ sort: "legal_name" }),
        mesaApi.entities.OrganizationModule.list({ sort: "organization_id" }),
      ]);
      return { organizations: organizations.items, access: access.items };
    },
  });

  const change = async (organizationId, moduleKey, status) => {
    try {
      await updateModule({ data: { organizationId, moduleKey, status } });
      await queryClient.invalidateQueries({ queryKey: ["platform-modules"] });
      toast.success(status === "active" ? "Módulo liberado para o cliente." : "Status do módulo atualizado.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível atualizar o módulo.");
    }
  };

  if (isPending) return <p className="text-sm text-muted-foreground">Carregando módulos…</p>;
  const organizations = data?.organizations || [];
  const access = data?.access || [];

  return <div>
    <PageHeader eyebrow="Administração SaaS" title="Módulos dos clientes" description="Libere, pause ou revogue recursos por organização. A liberação é conferida no servidor antes do acesso do cliente." />
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-[12px]">
          <thead className="border-b border-border bg-secondary/40 text-[10px] uppercase tracking-[0.12em] text-muted-foreground"><tr><th className="px-4 py-3">Organização</th>{MODULE_CATALOG.map((module) => <th key={module.key} className="px-4 py-3">{module.name}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {organizations.map((organization) => <tr key={organization.id}>
              <td className="px-4 py-3"><p className="font-medium">{organization.legal_name || organization.name}</p><p className="mt-0.5 text-[10.5px] text-muted-foreground">{organization.email || organization.id}</p></td>
              {MODULE_CATALOG.map((module) => {
                const item = access.find((row) => row.organization_id === organization.id && row.module_key === module.key);
                const status = item?.status || "revoked";
                return <td key={module.key} className="px-4 py-3"><p className={`mb-2 text-[10.5px] ${status === "active" ? "text-emerald-700" : "text-muted-foreground"}`}>{statusLabel[status]}</p><div className="flex gap-1"><Button size="sm" className="h-7 rounded-full px-2 text-[10px]" variant={status === "active" ? "default" : "outline"} onClick={() => change(organization.id, module.key, "active")}>Liberar</Button><Button size="sm" className="h-7 rounded-full px-2 text-[10px]" variant="ghost" onClick={() => change(organization.id, module.key, "paused")}>Pausar</Button></div></td>;
              })}
            </tr>)}
            {!organizations.length && <tr><td colSpan={MODULE_CATALOG.length + 1} className="px-4 py-10 text-center text-muted-foreground"><Blocks className="mx-auto mb-2 h-5 w-5" />Nenhuma organização cadastrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  </div>;
}
