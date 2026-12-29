import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, RefreshCw, Search } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { createClientOrganization, createEstablishment, deleteOrganization, setOrganizationStatus, updateOrganization } from "@/lib/server/platform";
import { saveOrganizationConnectTef, fetchOrganizationConnectTef } from "@/lib/server/connecttef-platform";
import { brl, formatDate, subscriptionLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import StatCard from "@/components/common/StatCard";

export const Route = createFileRoute("/_authed/platform/organizations")({
  component: OrganizationsPage,
  head: () => ({ meta: [{ title: "Organizações · MesaOS central" }] }),
});

const emptyForm = { legalName: "", document: "", email: "", phone: "", establishmentName: "", city: "", planId: "" };
const emptyEstablishmentForm = { organizationId: "", name: "", city: "", phone: "" };
const emptyOrganizationEdit = { id: "", legalName: "", document: "", email: "", phone: "", connecttefApiKey: "", connecttefDocument: "", connecttefWebhookToken: "" };

function OrganizationsPage() {
  const queryClient = useQueryClient();
  const createClient = useServerFn(createClientOrganization);
  const createEstablishmentServer = useServerFn(createEstablishment);
  const updateOrganizationServer = useServerFn(updateOrganization);
  const saveConnectTef = useServerFn(saveOrganizationConnectTef);
  const fetchConnectTef = useServerFn(fetchOrganizationConnectTef);
  const removeOrganization = useServerFn(deleteOrganization);
  const changeStatus = useServerFn(setOrganizationStatus);
  const [open, setOpen] = useState(false);
  const [establishmentOpen, setEstablishmentOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [organizationEdit, setOrganizationEdit] = useState(emptyOrganizationEdit);
  const [establishmentForm, setEstablishmentForm] = useState(emptyEstablishmentForm);
  const [saving, setSaving] = useState(false);
  const [savingEstablishment, setSavingEstablishment] = useState(false);
  const [search, setSearch] = useState("");

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-organizations"],
    queryFn: async () => {
      const [organizations, subscriptions, establishments, plans] = await Promise.all([
        mesaApi.entities.Organization.list(),
        mesaApi.entities.Subscription.list(),
        mesaApi.entities.Establishment.list(),
        mesaApi.entities.Plan.list({ sort: "sort_order" }),
      ]);
      return { organizations, subscriptions, establishments, plans };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform-organizations"] });
  const organizations = data?.organizations || [];
  const visibleOrganizations = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return organizations.filter((organization) => !term || `${organization.legal_name || ""} ${organization.email || ""} ${organization.document || ""}`.toLocaleLowerCase("pt-BR").includes(term));
  }, [organizations, search]);
  const subFor = (organizationId) => (data?.subscriptions || []).find((s) => s.organization_id === organizationId);
  const establishmentsFor = (organizationId) => (data?.establishments || []).filter((e) => e.organization_id === organizationId);

  const submit = async (event) => {
    event.preventDefault();
    if (!form.planId) return toast.error("Selecione um plano.");
    setSaving(true);
    try {
      const result = await createClient({ data: form });
      toast.success(
        result.ownerAssigned
          ? "Cliente criado e responsável vinculado."
          : "Cliente criado. Convite enviado ao responsável.",
      );
      setOpen(false);
      setForm(emptyForm);
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível criar o cliente.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (organization) => {
    if (!window.confirm(`Excluir permanentemente ${organization.legal_name}? Esta ação removerá usuários, estabelecimentos, pedidos, pagamentos, assinaturas e módulos.`)) return;
    const confirmation = window.prompt('Digite EXCLUIR para confirmar:');
    if (confirmation !== "EXCLUIR") return toast.error("Exclusão cancelada.");
    try {
      await removeOrganization({ data: { organizationId: organization.id, confirmation } });
      toast.success("Organização excluída.");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível excluir a organização.");
    }
  };

  const apply = async (organizationId, status) => {
    try {
      await changeStatus({ data: { organizationId, status } });
      toast.success("Situação atualizada.");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível alterar.");
    }
  };

  const submitOrganizationEdit = async (event) => {
    event.preventDefault();
    try {
      if (!organizationEdit.id) throw new Error("Selecione uma organização válida antes de salvar.");
      await updateOrganizationServer({ data: { organizationId: organizationEdit.id, legalName: organizationEdit.legalName, document: organizationEdit.document, email: organizationEdit.email, phone: organizationEdit.phone } });
      const hasConnectTef = Boolean(organizationEdit.connecttefApiKey || organizationEdit.connecttefDocument || organizationEdit.connecttefWebhookToken);
      if (hasConnectTef) {
        await saveConnectTef({ data: { organizationId: organizationEdit.id, apiKey: organizationEdit.connecttefApiKey, document: organizationEdit.connecttefDocument, webhookToken: organizationEdit.connecttefWebhookToken } });
      }
      toast.success(hasConnectTef ? "Organização atualizada e ConnectTEF salvo no servidor." : "Organização atualizada.");
      setOrganizationEdit(emptyOrganizationEdit);
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível atualizar a organização.");
    }
  };
  const submitEstablishment = async (event) => {
    event.preventDefault();
    setSavingEstablishment(true);
    try {
      await createEstablishmentServer({ data: establishmentForm });
      toast.success("Estabelecimento cadastrado.");
      setEstablishmentOpen(false);
      setEstablishmentForm(emptyEstablishmentForm);
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível cadastrar o estabelecimento.");
    } finally {
      setSavingEstablishment(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Clientes"
        title="Organizações"
        description="Cada organização é um cliente contratante, com seus estabelecimentos, usuários e assinatura isolados."
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="icon" aria-label="Atualizar organizações" title="Atualizar" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /></Button>
            <Button variant="outline" className="rounded-full" onClick={() => setEstablishmentOpen(true)}>
              <Plus className="mr-1 h-4 w-4" /> Novo estabelecimento
            </Button>
            <Button className="rounded-full" onClick={() => setOpen(true)}>
              <Plus className="mr-1 h-4 w-4" /> Novo cliente
            </Button>
          </div>
        }
      />

      {!isError && !isPending && <div className="mb-4 grid gap-3 sm:grid-cols-2"><StatCard label="Clientes ativos" value={organizations.filter((item) => item.status === "active").length} hint={`${organizations.length} organizações cadastradas`} /><StatCard label="Estabelecimentos" value={data?.establishments?.length || 0} hint="Unidades vinculadas aos clientes" tone="primary" /></div>}

      {isError ? <ErrorState title="Não foi possível carregar as organizações." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando organizações, planos e estabelecimentos…" /> : <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
        <div className="border-b border-border/70 p-4"><label className="relative block min-w-0 sm:ml-auto sm:max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar razão social, e-mail ou documento" className="pl-9" aria-label="Buscar organizações" /></label></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead>
              <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <th className="px-4 py-2.5 font-normal">Cliente</th>
                <th className="px-4 py-2.5 font-normal">Plano</th>
                <th className="px-4 py-2.5 font-normal">Assinatura</th>
                <th className="px-4 py-2.5 font-normal">Estabelecimentos</th>
                <th className="px-4 py-2.5 font-normal">Situação</th>
                <th className="px-4 py-2.5 text-right font-normal">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {visibleOrganizations.map((organization) => {
                const subscription = subFor(organization.id);
                const establishments = establishmentsFor(organization.id);
                return (
                  <tr key={organization.id} className="text-[12.5px]">
                    <td className="px-4 py-3">
                      <p className="font-medium">{organization.legal_name}</p>
                      <p className="text-[10.5px] text-muted-foreground">
                        {organization.email} · {organization.document || "sem documento"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {subscription?.plan_name || "—"}
                      <p className="num text-[10.5px]">{brl(subscription?.amount_cents)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill map={subscriptionLabel} value={subscription?.status} />
                      <p className="mt-1 text-[10.5px] text-muted-foreground">
                        próxima {formatDate(subscription?.next_billing_at)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {establishments.map((establishment) => establishment.name).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] ${
                          organization.status === "active"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : organization.status === "suspended"
                              ? "border-amber-200 bg-amber-50 text-amber-700"
                              : "border-border bg-secondary text-muted-foreground"
                        }`}
                      >
                        {organization.status === "active" ? "ativo" : organization.status === "suspended" ? "suspenso" : "cancelado"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {organization.status === "active" ? (
                          <button
                            onClick={() => apply(organization.id, "suspended")}
                            className="rounded-full border border-border px-2.5 py-1 text-[10.5px] hover:bg-secondary"
                          >
                            suspender
                          </button>
                        ) : (
                          <button
                            onClick={() => apply(organization.id, "active")}
                            className="rounded-full bg-foreground px-2.5 py-1 text-[10.5px] text-background"
                          >
                            reativar
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            setOrganizationEdit({ id: organization.id, legalName: organization.legal_name || "", document: organization.document || "", email: organization.email || "", phone: organization.phone || "", connecttefApiKey: "", connecttefDocument: organization.connecttef_document || "", connecttefWebhookToken: "" });
                            try {
                              const ct = await fetchConnectTef({ data: { organizationId: organization.id } });
                              setOrganizationEdit((current) => ({ ...current, connecttefApiKey: ct.apiKeyMasked, connecttefWebhookToken: ct.webhookTokenMasked }));
                            } catch { /* API key mask is optional */ }
                          }}
                          className="rounded-full border border-border px-2.5 py-1 text-[10.5px] hover:bg-secondary"
                        >
                          editar
                        </button>
                        <button
                          onClick={() => remove(organization)}
                          className="rounded-full border border-rose-200 px-2.5 py-1 text-[10.5px] text-rose-700 hover:bg-rose-50"
                        >
                          excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {visibleOrganizations.length === 0 && (
          <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">{organizations.length ? "Nenhuma organização corresponde à busca." : "Nenhum cliente cadastrado ainda."}</p>
        )}
      </div>}

      <Dialog open={Boolean(organizationEdit.id)} onOpenChange={(open) => !open && setOrganizationEdit(emptyOrganizationEdit)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="font-display text-xl">Editar organização</DialogTitle></DialogHeader>
          <form onSubmit={submitOrganizationEdit} className="space-y-3">
            <div className="space-y-1.5"><Label>Razão social</Label><Input value={organizationEdit.legalName} onChange={(event) => setOrganizationEdit({ ...organizationEdit, legalName: event.target.value })} required /></div>
            <div className="space-y-1.5"><Label>Documento</Label><Input value={organizationEdit.document} onChange={(event) => setOrganizationEdit({ ...organizationEdit, document: event.target.value })} /></div>
            <div className="space-y-1.5"><Label>E-mail</Label><Input type="email" value={organizationEdit.email} onChange={(event) => setOrganizationEdit({ ...organizationEdit, email: event.target.value })} required /></div>
            <div className="space-y-1.5"><Label>Telefone</Label><Input value={organizationEdit.phone} onChange={(event) => setOrganizationEdit({ ...organizationEdit, phone: event.target.value })} /></div>
            <div className="border-t border-border pt-3"><p className="mb-2 text-xs font-medium">ConnectTEF / Smart POS</p><div className="space-y-1.5"><Label>API Key do Portal ConnectTEF</Label><Input type="password" value={organizationEdit.connecttefApiKey} onChange={(event) => setOrganizationEdit({ ...organizationEdit, connecttefApiKey: event.target.value })} placeholder={organizationEdit.connecttefApiKey ? "Já configurada — informe nova para atualizar" : "Cole a chave do Portal ConnectTEF"} /><p className="mt-1 text-[11px] text-muted-foreground">A chave é gravada no servidor e não é exibida de volta. Deixe vazio para manter a atual.</p></div><div className="mt-2 space-y-1.5"><Label>CPF/CNPJ ConnectTEF</Label><Input value={organizationEdit.connecttefDocument} onChange={(event) => setOrganizationEdit({ ...organizationEdit, connecttefDocument: event.target.value })} placeholder="Somente números" /></div><div className="mt-2 space-y-1.5"><Label>Token Bearer do webhook</Label><Input type="password" value={organizationEdit.connecttefWebhookToken} onChange={(event) => setOrganizationEdit({ ...organizationEdit, connecttefWebhookToken: event.target.value })} placeholder={organizationEdit.connecttefWebhookToken ? "Já configurado — informe novo para atualizar" : "Token configurado no Portal ConnectTEF (mínimo 16 caracteres)"} /></div></div>
            <Button type="submit" className="w-full rounded-full">Salvar alterações</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={establishmentOpen} onOpenChange={setEstablishmentOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Cadastrar estabelecimento</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitEstablishment} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Organização</Label>
              <select
                value={establishmentForm.organizationId}
                onChange={(event) => setEstablishmentForm({ ...establishmentForm, organizationId: event.target.value })}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
                required
              >
                <option value="">Selecione a organização…</option>
                {(data?.organizations || []).map((organization) => (
                  <option key={organization.id} value={organization.id}>{organization.legal_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Nome do estabelecimento</Label>
              <Input value={establishmentForm.name} onChange={(event) => setEstablishmentForm({ ...establishmentForm, name: event.target.value })} placeholder="Unidade Centro" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cidade</Label>
                <Input value={establishmentForm.city} onChange={(event) => setEstablishmentForm({ ...establishmentForm, city: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Telefone</Label>
                <Input value={establishmentForm.phone} onChange={(event) => setEstablishmentForm({ ...establishmentForm, phone: event.target.value })} />
              </div>
            </div>
            <Button type="submit" className="w-full rounded-full" disabled={savingEstablishment || !(data?.organizations || []).length}>
              {savingEstablishment ? "Salvando…" : "Cadastrar estabelecimento"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Novo cliente</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-1.5">
                <Label>Razão social</Label>
                <Input value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Documento</Label>
                <Input value={form.document} onChange={(e) => setForm({ ...form, document: e.target.value })} placeholder="CNPJ ou CPF" />
              </div>
              <div className="space-y-1.5">
                <Label>Telefone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>E-mail do responsável</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Estabelecimento</Label>
                <Input value={form.establishmentName} onChange={(e) => setForm({ ...form, establishmentName: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Cidade</Label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>Plano</Label>
                <select
                  value={form.planId}
                  onChange={(e) => setForm({ ...form, planId: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
                  required
                >
                  <option value="">Selecione…</option>
                  {(data?.plans || []).filter((p) => p.status !== "archived").map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} · {brl(plan.monthly_price_cents)}/mês
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <Button type="submit" className="w-full rounded-full" disabled={saving}>
              {saving ? "Criando…" : "Criar cliente e enviar convite"}
            </Button>
            <p className="text-[10.5px] text-muted-foreground">
              A organização nasce em período de teste. O acesso é liberado ao responsável pelo convite por e-mail.
            </p>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
