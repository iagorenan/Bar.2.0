import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, Check, Layers3, RefreshCw, Search } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { MODULE_CATALOG, MODULE_GROUPS } from "@/lib/server/module-catalog";
import { setOrganizationModule } from "@/lib/server/modules";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { ErrorState, EmptyState, LoadingState } from "@/components/common/QueryFeedback";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authed/platform/modules")({
  component: PlatformModulesPage,
  head: () => ({ meta: [{ title: "Módulos · MesaOS Central" }] }),
});

const statusLabel = { active: "Liberado", paused: "Pausado", revoked: "Revogado" };
const statusTone = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-800",
  paused: "border-amber-200 bg-amber-50 text-amber-800",
  revoked: "border-border bg-muted/50 text-muted-foreground",
};

function PlatformModulesPage() {
  const queryClient = useQueryClient();
  const updateModule = useServerFn(setOrganizationModule);
  const [search, setSearch] = useState("");
  const [working, setWorking] = useState("");
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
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
    const id = `${organizationId}:${moduleKey}`;
    setWorking(id);
    try {
      await updateModule({ data: { organizationId, moduleKey, status } });
      await queryClient.invalidateQueries({ queryKey: ["platform-modules"] });
      toast.success(status === "active" ? "Módulo liberado para o cliente." : status === "paused" ? "Módulo pausado." : "Acesso ao módulo revogado.");
    } catch (mutationError) {
      toast.error(mutationError?.message || "Não foi possível atualizar o módulo.");
    } finally {
      setWorking("");
    }
  };

  const organizations = data?.organizations || [];
  const access = data?.access || [];
  const visibleOrganizations = organizations.filter((organization) => `${organization.legal_name || organization.name || ""} ${organization.email || ""}`.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")));
  const activeGrants = access.filter((item) => item.status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administração SaaS" title="Módulos dos clientes" description="Gerencie os recursos disponíveis para cada organização, com o status e as ações reunidos no mesmo lugar." action={<Button type="button" variant="outline" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>} />
      {isError ? <ErrorState title="Não foi possível carregar os módulos." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando organizações e acessos…" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            <StatCard label="Organizações" value={organizations.length} hint="Contas de clientes cadastradas" />
            <StatCard label="Módulos no catálogo" value={MODULE_CATALOG.length} hint="Recursos que podem ser administrados" />
            <div className="col-span-2 xl:col-span-1"><StatCard label="Acessos liberados" value={activeGrants} hint="Módulos ativos entre todas as organizações" tone="primary" /></div>
          </div>

          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div><h2 className="font-display text-xl font-semibold">Acessos por organização</h2><p className="mt-1 text-sm text-muted-foreground">{visibleOrganizations.length} de {organizations.length} organizações</p></div>
              <label className="relative min-w-0 sm:w-80"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar organização" className="pl-9" aria-label="Buscar organização" /></label>
            </div>
            {visibleOrganizations.length === 0 ? <div className="rounded-2xl border border-border bg-card"><EmptyState title={organizations.length ? "Nenhuma organização corresponde à busca" : "Nenhuma organização cadastrada"} description={organizations.length ? "Tente buscar pelo nome ou e-mail do cliente." : "Cadastre uma organização para configurar os módulos."} /></div> : (
              <div className="grid gap-4 2xl:grid-cols-2">
                {visibleOrganizations.map((organization) => {
                  const organizationAccess = access.filter((item) => item.organization_id === organization.id);
                  const enabledCount = organizationAccess.filter((item) => item.status === "active").length;
                  return (
                    <article key={organization.id} className="min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
                      <header className="flex min-w-0 items-start justify-between gap-3 border-b border-border/70 bg-muted/20 px-4 py-4 sm:px-5">
                        <div className="flex min-w-0 items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="h-5 w-5" aria-hidden="true" /></span><div className="min-w-0"><h3 className="truncate font-display text-base font-semibold">{organization.legal_name || organization.name || "Organização sem nome"}</h3><p className="mt-0.5 break-all text-xs text-muted-foreground">{organization.email || organization.id}</p></div></div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/15 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary"><Check className="h-3.5 w-3.5" aria-hidden="true" />{enabledCount}/{MODULE_CATALOG.length}</span>
                      </header>
                      <div className="space-y-5 p-4 sm:p-5">
                        {MODULE_GROUPS.map((group) => {
                          const modules = MODULE_CATALOG.filter((module) => module.group === group);
                          if (!modules.length) return null;
                          return <section key={group} aria-label={group}>
                            <h4 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"><Layers3 className="h-3.5 w-3.5" aria-hidden="true" />{group}</h4>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {modules.map((module) => {
                                const item = organizationAccess.find((row) => row.module_key === module.key);
                                const status = item?.status || "revoked";
                                const id = `${organization.id}:${module.key}`;
                                const busy = working === id;
                                return <div key={module.key} className="min-w-0 rounded-xl border border-border/70 bg-background p-3">
                                  <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{module.name}</p><p className="mt-0.5 min-h-8 text-xs leading-relaxed text-muted-foreground">{module.description}</p></div><span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusTone[status] || statusTone.revoked}`}>{statusLabel[status] || statusLabel.revoked}</span></div>
                                  <div className="mt-3 flex flex-wrap gap-1.5">
                                    <Button type="button" size="sm" className="h-8 rounded-lg px-2.5 text-xs" variant={status === "active" ? "default" : "outline"} disabled={busy || status === "active"} onClick={() => change(organization.id, module.key, "active")}>Liberar</Button>
                                    <Button type="button" size="sm" className="h-8 rounded-lg px-2.5 text-xs" variant={status === "paused" ? "secondary" : "ghost"} disabled={busy || status === "paused" || status === "revoked"} onClick={() => change(organization.id, module.key, "paused")}>Pausar</Button>
                                    {status !== "revoked" && <Button type="button" size="sm" className="h-8 rounded-lg px-2.5 text-xs text-destructive hover:text-destructive" variant="ghost" disabled={busy} onClick={() => change(organization.id, module.key, "revoked")}>Revogar</Button>}
                                  </div>
                                </div>;
                              })}
                            </div>
                          </section>;
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
