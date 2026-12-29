import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Clock3, Plus, RefreshCw, Send, ShieldAlert } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl, formatDate, toCents } from "@/lib/format";
import { approveSaaSPayout, assignSaaSVendorToOrganization, createSaaSCommission, createSaaSVendor, getSaaSVendorFinance, prepareSaaSPayout, refreshSaaSPayout } from "@/lib/server/saas-finance";

export const Route = createFileRoute("/_authed/platform/vendors")({
  component: VendorsPage,
  head: () => ({ meta: [{ title: "Vendedores e repasses · MesaOS central" }] }),
});

const payoutLabel = {
  pending_approval: "Aguardando aprovação",
  sending: "Enviando",
  processing: "Em processamento",
  under_review: "Em revisão",
  paid: "Pago",
  failed: "Falhou",
};

function VendorsPage() {
  const queryClient = useQueryClient();
  const load = useServerFn(getSaaSVendorFinance);
  const addVendor = useServerFn(createSaaSVendor);
  const addCommission = useServerFn(createSaaSCommission);
  const preparePayout = useServerFn(prepareSaaSPayout);
  const approvePayout = useServerFn(approveSaaSPayout);
  const checkPayout = useServerFn(refreshSaaSPayout);
  const assignVendor = useServerFn(assignSaaSVendorToOrganization);
  const [vendorForm, setVendorForm] = useState({ name: "", email: "", document: "", pixKey: "", commissionRate: "", active: true });
  const [commissionForm, setCommissionForm] = useState({ vendorId: "", amount: "", reference: "", description: "" });
  const [vendorAssignments, setVendorAssignments] = useState({});
  const [working, setWorking] = useState("");
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({ queryKey: ["platform-vendor-finance"], queryFn: () => load({ data: {} }) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform-vendor-finance"] });

  const submitVendor = async (event) => {
    event.preventDefault(); setWorking("vendor");
    try { await addVendor({ data: { ...vendorForm, commissionRate: Number(vendorForm.commissionRate || 0) } }); setVendorForm({ name: "", email: "", document: "", pixKey: "", commissionRate: "", active: true }); toast.success("Vendedor cadastrado."); refresh(); }
    catch (error) { toast.error(error?.message || "Não foi possível cadastrar o vendedor."); }
    finally { setWorking(""); }
  };
  const submitCommission = async (event) => {
    event.preventDefault(); const amountCents = toCents(commissionForm.amount);
    if (!amountCents) return toast.error("Informe um valor maior que zero.");
    setWorking("commission");
    try { await addCommission({ data: { vendorId: commissionForm.vendorId, amountCents, reference: commissionForm.reference, description: commissionForm.description } }); setCommissionForm({ vendorId: commissionForm.vendorId, amount: "", reference: "", description: "" }); toast.success("Comissão liberada para repasse."); refresh(); }
    catch (error) { toast.error(error?.message || "Não foi possível registrar a comissão."); }
    finally { setWorking(""); }
  };
  const prepare = async (vendorId) => {
    setWorking(vendorId);
    try { await preparePayout({ data: { vendorId } }); toast.success("Repasse preparado e aguardando aprovação."); refresh(); }
    catch (error) { toast.error(error?.message || "Não foi possível preparar o repasse."); }
    finally { setWorking(""); }
  };
  const saveAssignment = async (organizationId) => {
    const vendorId = vendorAssignments[organizationId] ?? (data?.organizations || []).find((org) => org.id === organizationId)?.vendor_id ?? "";
    setWorking(`org:${organizationId}`);
    try { await assignVendor({ data: { organizationId, vendorId } }); toast.success("Vendedor vinculado à organização."); refresh(); }
    catch (error) { toast.error(error?.message || "Não foi possível vincular o vendedor."); }
    finally { setWorking(""); }
  };
  const approve = async (payout) => {
    if (!window.confirm(`Enviar ${brl(payout.amount_cents)} para ${payout.vendor_name} pela Efí? Esta ação inicia uma transferência Pix.`)) return;
    setWorking(payout.id);
    try { await approvePayout({ data: { payoutId: payout.id } }); toast.success("Envio solicitado à Efí."); refresh(); }
    catch (error) { toast.error(error?.message || "A Efí não confirmou o envio."); refresh(); }
    finally { setWorking(""); }
  };
  const refreshPayout = async (payoutId) => {
    setWorking(payoutId);
    try { const result = await checkPayout({ data: { payoutId } }); toast.success(result.status === "paid" ? "Pix confirmado pela Efí." : `Status Efí: ${result.providerStatus || "em processamento"}.`); refresh(); }
    catch (error) { toast.error(error?.message || "Não foi possível consultar o Pix."); }
    finally { setWorking(""); }
  };

  if (isError) return <div><PageHeader eyebrow="Financeiro SaaS" title="Vendedores e repasses" description="Cadastre vendedores, registre comissões liberadas e acompanhe os repasses Pix pela Efí." /><ErrorState title="Não foi possível carregar o financeiro dos vendedores." message={error?.message} onRetry={refetch} /></div>;
  if (isLoading) return <div><PageHeader eyebrow="Financeiro SaaS" title="Vendedores e repasses" description="Cadastre vendedores, registre comissões liberadas e acompanhe os repasses Pix pela Efí." action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className="mr-2 h-4 w-4 animate-spin" />Atualizar</Button>} /><LoadingState label="Carregando vendedores, comissões e repasses…" /></div>;

  const commissionsByVendor = (data?.commissions || []).reduce((totals, item) => {
    if (item.status === "available") totals[item.vendor_id] = (totals[item.vendor_id] || 0) + Number(item.amount_cents || 0);
    return totals;
  }, {});
  const pendingByVendor = new Set((data?.payouts || []).filter((item) => ["pending_approval", "sending", "processing", "under_review"].includes(item.status)).map((item) => item.vendor_id));

  return <div>
    <PageHeader eyebrow="Financeiro SaaS" title="Vendedores e repasses" description="Cadastre vendedores, registre comissões liberadas e aprove cada envio Pix pela Efí." action={<Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Atualizar</Button>} />

    {!data?.pixReady && <div className="mb-5 flex gap-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-4 text-amber-950 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-100"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="text-sm font-medium">Envio Pix ainda não configurado</p><p className="mt-1 text-xs leading-relaxed">Cadastre o certificado P12, a senha e a chave pagadora na tela de Cobranças. A conta Efí também precisa ter o escopo <code>pix.send</code> ativo. Os repasses podem ser preparados enquanto isso; o envio ficará bloqueado.</p></div></div>}

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Cadastrar vendedor</h2>
        <form onSubmit={submitVendor} className="mt-4 space-y-3">
          <div className="space-y-1.5"><Label htmlFor="vendor-name">Nome</Label><Input id="vendor-name" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} required maxLength={120} /></div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="vendor-email">E-mail</Label><Input id="vendor-email" type="email" value={vendorForm.email} onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })} /></div><div className="space-y-1.5"><Label htmlFor="vendor-document">CPF/CNPJ</Label><Input id="vendor-document" value={vendorForm.document} onChange={(e) => setVendorForm({ ...vendorForm, document: e.target.value })} maxLength={30} /></div></div>
          <div className="space-y-1.5"><Label htmlFor="vendor-rate">Comissão sobre faturas pagas (%)</Label><Input id="vendor-rate" type="number" min="0" max="100" step="0.01" value={vendorForm.commissionRate} onChange={(e) => setVendorForm({ ...vendorForm, commissionRate: e.target.value })} placeholder="0" /></div>
          <div className="space-y-1.5"><Label htmlFor="vendor-pix">Chave Pix</Label><Input id="vendor-pix" value={vendorForm.pixKey} onChange={(e) => setVendorForm({ ...vendorForm, pixKey: e.target.value })} required autoComplete="off" maxLength={200} /><p className="text-[11px] text-muted-foreground">A chave é criptografada. A tela mostra somente os quatro últimos caracteres.</p></div>
          <Button type="submit" className="w-full" disabled={working === "vendor"}><Plus className="mr-2 h-4 w-4" />{working === "vendor" ? "Salvando…" : "Cadastrar vendedor"}</Button>
        </form>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Liberar comissão</h2>
        <p className="mt-1 text-xs text-muted-foreground">Lance aqui comissões já validadas. O saldo só entra no repasse depois desta confirmação manual.</p>
        <form onSubmit={submitCommission} className="mt-4 space-y-3">
          <div className="space-y-1.5"><Label htmlFor="commission-vendor">Vendedor</Label><select id="commission-vendor" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={commissionForm.vendorId} onChange={(e) => setCommissionForm({ ...commissionForm, vendorId: e.target.value })} required><option value="">Selecione…</option>{(data?.vendors || []).filter((vendor) => vendor.active).map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="commission-amount">Valor (R$)</Label><Input id="commission-amount" value={commissionForm.amount} onChange={(e) => setCommissionForm({ ...commissionForm, amount: e.target.value })} inputMode="decimal" placeholder="0,00" required /></div><div className="space-y-1.5"><Label htmlFor="commission-ref">Referência</Label><Input id="commission-ref" value={commissionForm.reference} onChange={(e) => setCommissionForm({ ...commissionForm, reference: e.target.value })} placeholder="Venda, contrato ou competência" required maxLength={240} /></div></div>
          <div className="space-y-1.5"><Label htmlFor="commission-description">Observação</Label><Input id="commission-description" value={commissionForm.description} onChange={(e) => setCommissionForm({ ...commissionForm, description: e.target.value })} maxLength={240} /></div>
          <Button type="submit" variant="outline" className="w-full" disabled={working === "commission" || !(data?.vendors || []).some((vendor) => vendor.active)}><CheckCircle2 className="mr-2 h-4 w-4" />{working === "commission" ? "Registrando…" : "Registrar comissão"}</Button>
        </form>
      </section>
    </div>

    <section className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><div><h2 className="text-sm font-semibold">Saldo por vendedor</h2><p className="mt-0.5 text-xs text-muted-foreground">Somente comissões aprovadas e ainda não vinculadas a um repasse.</p></div><span className="text-xs text-muted-foreground">{(data?.vendors || []).length} vendedores</span></div>
      {isLoading ? <p className="p-6 text-sm text-muted-foreground">Carregando vendedores…</p> : (data?.vendors || []).length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">Cadastre o primeiro vendedor para iniciar os repasses.</p> : <div className="divide-y divide-border/70">{data.vendors.map((vendor) => <div key={vendor.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-medium">{vendor.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{vendor.email || "Sem e-mail"} · Pix •••• {vendor.pix_key_hint}</p></div><div className="flex items-center justify-between gap-4 sm:justify-end"><div className="text-right"><p className="num text-sm font-semibold">{brl(commissionsByVendor[vendor.id] || 0)}</p><p className="text-[11px] text-muted-foreground">disponível</p></div><Button size="sm" variant="outline" disabled={working === vendor.id || !commissionsByVendor[vendor.id] || pendingByVendor.has(vendor.id)} onClick={() => prepare(vendor.id)}><Clock3 className="mr-1.5 h-3.5 w-3.5" />Preparar repasse</Button></div></div>)}</div>}
    </section>

    <section className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">Vincular organizações</h2><p className="mt-0.5 text-xs text-muted-foreground">Faturas pagas geram comissão automaticamente pela taxa do vendedor associado.</p></div>
      {(data?.organizations || []).length === 0 ? <p className="p-6 text-sm text-muted-foreground">Nenhuma organização cadastrada.</p> : <div className="divide-y divide-border/70">{data.organizations.map((organization) => <div key={organization.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center"><p className="min-w-0 flex-1 truncate text-sm">{organization.name}</p><select aria-label={`Vendedor de ${organization.name}`} className="h-9 min-w-52 rounded-md border border-input bg-background px-3 text-sm" value={vendorAssignments[organization.id] ?? organization.vendor_id} onChange={(e) => setVendorAssignments({ ...vendorAssignments, [organization.id]: e.target.value })}><option value="">Sem vendedor</option>{(data?.vendors || []).filter((vendor) => vendor.active).map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name} · {(vendor.commission_rate_bps / 100).toLocaleString("pt-BR")} %</option>)}</select><Button size="sm" variant="outline" disabled={working === `org:${organization.id}`} onClick={() => saveAssignment(organization.id)}>Salvar vínculo</Button></div>)}</div>}
    </section>

    <section className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">Histórico de repasses</h2><p className="mt-0.5 text-xs text-muted-foreground">O botão de aprovação solicita uma única transferência usando o identificador idempotente Efí.</p></div>
      {(data?.payouts || []).length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">Nenhum repasse preparado.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead><tr className="border-b border-border text-muted-foreground"><th className="px-4 py-3 font-medium">Vendedor</th><th className="px-4 py-3 font-medium">Data</th><th className="px-4 py-3 font-medium">Situação</th><th className="px-4 py-3 text-right font-medium">Valor</th><th className="px-4 py-3 text-right font-medium">Ação</th></tr></thead><tbody className="divide-y divide-border/70">{data.payouts.map((payout) => <tr key={payout.id}><td className="px-4 py-3 font-medium">{payout.vendor_name}</td><td className="px-4 py-3 text-muted-foreground">{formatDate(payout.created_date)}</td><td className="px-4 py-3"><span>{payoutLabel[payout.status] || payout.status}</span>{payout.provider_status && <span className="ml-2 text-muted-foreground">({payout.provider_status})</span>}{payout.last_error && <p className="mt-1 max-w-sm text-[10px] text-destructive">{payout.last_error}</p>}</td><td className="num px-4 py-3 text-right">{brl(payout.amount_cents)}</td><td className="px-4 py-3 text-right">{payout.status === "pending_approval" && <Button size="sm" disabled={working === payout.id} onClick={() => approve(payout)}><Send className="mr-1.5 h-3.5 w-3.5" />{working === payout.id ? "Enviando…" : "Aprovar e enviar"}</Button>}{["processing", "under_review"].includes(payout.status) && <Button size="sm" variant="outline" disabled={working === payout.id} onClick={() => refreshPayout(payout.id)}>Consultar Efí</Button>}{payout.e2e_id && <span className="ml-2 font-mono text-[10px] text-muted-foreground">{payout.e2e_id}</span>}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
