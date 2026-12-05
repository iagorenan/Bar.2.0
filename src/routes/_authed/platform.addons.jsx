import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { listPlatformAddons, setPlanAddonStatus } from "@/lib/server/platform";
import { useServerFn } from "@tanstack/react-start";
import { formatDateTime, brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/platform/addons")({ component: PlatformAddonsPage, head: () => ({ meta: [{ title: "Add-ons · MesaOS central" }] }) });

function PlatformAddonsPage() {
  const queryClient = useQueryClient();
  const fetchAddons = useServerFn(listPlatformAddons);
  const updateAddon = useServerFn(setPlanAddonStatus);
  const { data = { organizations: [], addons: [] }, isPending } = useQuery({ queryKey: ["platform-addons"], queryFn: async () => { const [organizations, addons] = await Promise.all([mesaApi.entities.Organization.list({ sort: "legal_name" }), fetchAddons({ data: {} })]); return { organizations, addons }; } });
  const approve = async (addon, status) => { try { await updateAddon({ data: { addonId: addon.id, status } }); await queryClient.invalidateQueries({ queryKey: ["platform-addons"] }); toast.success(status === "active" ? "Add-on aprovado." : "Solicitação rejeitada."); } catch (error) { toast.error(error?.message || "Não foi possível atualizar o add-on."); } };
  return <div><PageHeader eyebrow="Receita e operação" title="Add-ons e módulos" description="Acompanhe solicitações de máquinas, módulos habilitados e receita adicional por organização." /><section className="rounded-2xl border border-border bg-card shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground"><th className="px-4 py-3">Organização</th><th className="px-4 py-3">Add-on</th><th className="px-4 py-3">Quantidade</th><th className="px-4 py-3">Valor</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Solicitado</th><th className="px-4 py-3">Ações</th></tr></thead><tbody>{data.addons.map((addon) => { const organization = data.organizations.find((item) => item.id === addon.organization_id); return <tr className="border-b border-border/70" key={addon.id}><td className="px-4 py-3 font-medium">{organization?.legal_name || addon.organization_id}</td><td className="px-4 py-3">{addon.name || addon.addon_key}</td><td className="px-4 py-3">{addon.quantity || 0}</td><td className="px-4 py-3">{brl(addon.total_price_cents || 0)}</td><td className="px-4 py-3">{addon.status}</td><td className="px-4 py-3 text-muted-foreground">{formatDateTime(addon.requested_at || addon.created_date)}</td><td className="px-4 py-3"><div className="flex gap-2">{addon.status === "pending" && <><Button size="sm" onClick={() => approve(addon, "active")}><Check className="mr-1 h-3.5 w-3.5" />Aprovar</Button><Button size="sm" variant="outline" onClick={() => approve(addon, "rejected")}><X className="mr-1 h-3.5 w-3.5" />Rejeitar</Button></>}</div></td></tr>; })}</tbody></table></div>{isPending && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Carregando add-ons…</p>}{!isPending && data.addons.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nenhuma solicitação de add-on encontrada.</p>}</section></div>;
}
