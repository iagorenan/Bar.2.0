import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, RefreshCw, Search, X } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { listPlatformAddons, setPlanAddonStatus } from "@/lib/server/platform";
import { formatDateTime, brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, EmptyState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authed/platform/addons")({ component: PlatformAddonsPage, head: () => ({ meta: [{ title: "Add-ons · MesaOS central" }] }) });

function PlatformAddonsPage() {
  const queryClient = useQueryClient();
  const fetchAddons = useServerFn(listPlatformAddons);
  const updateAddon = useServerFn(setPlanAddonStatus);
  const [search, setSearch] = useState("");
  const [working, setWorking] = useState("");
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-addons"],
    queryFn: async () => {
      const [organizations, addons] = await Promise.all([mesaApi.entities.Organization.list({ sort: "legal_name" }), fetchAddons({ data: {} })]);
      return { organizations, addons };
    },
  });
  const approve = async (addon, status) => {
    setWorking(addon.id);
    try {
      await updateAddon({ data: { addonId: addon.id, status } });
      await queryClient.invalidateQueries({ queryKey: ["platform-addons"] });
      toast.success(status === "active" ? "Add-on aprovado." : "Solicitação rejeitada.");
    } catch (requestError) { toast.error(requestError?.message || "Não foi possível atualizar o add-on."); }
    finally { setWorking(""); }
  };
  const addons = data?.addons || [];
  const organizations = data?.organizations || [];
  const organizationName = (id) => organizations.find((item) => item.id === id)?.legal_name || id;
  const visibleAddons = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return addons.filter((addon) => !term || `${organizationName(addon.organization_id)} ${addon.name || ""} ${addon.addon_key || ""} ${addon.status || ""}`.toLocaleLowerCase("pt-BR").includes(term));
  }, [addons, organizations, search]);
  const pendingCount = addons.filter((addon) => addon.status === "pending").length;

  return (
    <div>
      <PageHeader eyebrow="Receita e operação" title="Add-ons e módulos" description="Revise solicitações de equipamentos e acompanhe a receita adicional por cliente." action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>} />
      {!isError && !isPending && <p className="mb-4 text-sm text-muted-foreground">{pendingCount} solicitações aguardam análise · {addons.length} no total</p>}
      {isError ? <ErrorState title="Não foi possível carregar os add-ons." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando solicitações…" /> : (
        <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold">Solicitações</h2><p className="mt-1 text-xs text-muted-foreground">Aprovações e receita adicional por organização</p></div><label className="relative min-w-0 sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar organização ou add-on" className="pl-9" aria-label="Buscar add-ons" /></label></div>
          {visibleAddons.length === 0 ? <EmptyState title={addons.length ? "Nenhuma solicitação corresponde à busca" : "Nenhuma solicitação de add-on"} description={addons.length ? "Tente outro termo." : "Quando um cliente solicitar um add-on, ele aparecerá aqui."} /> : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Organização</th><th className="px-4 py-3 font-medium">Add-on</th><th className="px-4 py-3 font-medium">Quantidade</th><th className="px-4 py-3 font-medium">Valor</th><th className="px-4 py-3 font-medium">Situação</th><th className="px-4 py-3 font-medium">Solicitado</th><th className="px-4 py-3 text-right font-medium">Ações</th></tr></thead><tbody className="divide-y divide-border/70">{visibleAddons.map((addon) => <tr className="text-xs transition-colors hover:bg-muted/25" key={addon.id}><td className="px-4 py-3 font-medium">{organizationName(addon.organization_id)}</td><td className="px-4 py-3">{addon.name || addon.addon_key}</td><td className="px-4 py-3">{addon.quantity || 0}</td><td className="num px-4 py-3">{brl(addon.total_price_cents || 0)}</td><td className="px-4 py-3 capitalize">{addon.status}</td><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(addon.requested_at || addon.created_date)}</td><td className="px-4 py-3 text-right">{addon.status === "pending" ? <div className="flex justify-end gap-2"><Button size="sm" disabled={working === addon.id} onClick={() => approve(addon, "active")}><Check className="mr-1 h-3.5 w-3.5" />Aprovar</Button><Button size="sm" variant="outline" disabled={working === addon.id} onClick={() => approve(addon, "rejected")}><X className="mr-1 h-3.5 w-3.5" />Rejeitar</Button></div> : <span className="text-muted-foreground">—</span>}</td></tr>)}</tbody></table></div>}
        </section>
      )}
    </div>
  );
}
