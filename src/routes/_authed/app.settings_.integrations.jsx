import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, CircleAlert, CreditCard, PlugZap, RefreshCw, Store, Unplug } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspace } from "@/lib/workspace";
import { generateSmartPosQrCode, saveSmartPosConfig } from "@/lib/server/connecttef";
import { getIfoodIntegration, listIfoodStores, connectIfoodStore, disconnectIfoodStore, checkIfoodStore } from "@/lib/server/ifood";
import { listAvailableModules } from "@/lib/server/modules";

export const Route = createFileRoute("/_authed/app/settings_/integrations")({ component: IntegrationsPage, head: () => ({ meta: [{ title: "Integrações · MesaOS" }] }) });

const alwaysVisibleIntegrations = [
  { key: "integration:ifood", providerKey: "ifood", name: "iFood", description: "Pedidos, eventos e status da loja iFood." },
  { key: "integration:uber_eats", providerKey: "uber_eats", name: "Uber Eats", description: "Conexão com o Uber Eats." },
  { key: "integration:99food", providerKey: "99food", name: "99Food", description: "Conexão com o 99Food." },
];

function IntegrationsPage() {
  const { integrations, refresh, organization, establishment } = useWorkspace();
  const getModules = useServerFn(listAvailableModules);
  const getIfood = useServerFn(getIfoodIntegration);
  const getStores = useServerFn(listIfoodStores);
  const connect = useServerFn(connectIfoodStore);
  const disconnect = useServerFn(disconnectIfoodStore);
  const check = useServerFn(checkIfoodStore);
  const generateSmartPosQr = useServerFn(generateSmartPosQrCode);
  const saveSmartPos = useServerFn(saveSmartPosConfig);
  const [modules, setModules] = useState([]);
  const [smartPosStatus, setSmartPosStatus] = useState("locked");
  const [smartPosDocument, setSmartPosDocument] = useState("");
  const [smartPosReference, setSmartPosReference] = useState("");
  const [smartPosQr, setSmartPosQr] = useState("");
  const [smartPosWarning, setSmartPosWarning] = useState("");
  const [smartPosId, setSmartPosId] = useState("");
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [busy, setBusy] = useState("");
  const [ifood, setIfood] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    setSmartPosDocument((current) => current || organization?.connecttef_document || establishment?.connecttef_document || "");
    setSmartPosId((current) => current || establishment?.connecttef_smartpos_id || "");
  }, [establishment?.id, establishment?.connecttef_document, establishment?.connecttef_smartpos_id, organization?.connecttef_document]);

  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const available = await getModules();
      const state = await getIfood().catch((error) => ({ error: error?.message || "Não foi possível consultar o iFood." }));
      const byKey = new Map((available || []).map((item) => [item.key, item]));
      setSmartPosStatus(byKey.get("smartpos")?.status || "locked");
      setModules(alwaysVisibleIntegrations.map((item) => ({ ...item, ...(byKey.get(item.key) || {}), status: byKey.get(item.key)?.status || "locked" })));
      setIfood(state);
    } catch (error) {
      setLoadError(error?.message || "Não foi possível carregar as integrações.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (key, action) => {
    setBusy(key);
    try {
      await action();
      await load();
      await refresh();
      toast.success("Integração atualizada.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível concluir a operação.");
    } finally {
      setBusy("");
    }
  };

  const findIfoodStores = async () => {
    setBusy("ifood-stores");
    setStores([]);
    setSelectedStoreId("");
    try {
      const availableStores = await getStores();
      setStores(availableStores);
      if (!availableStores.length) toast.info("Não há lojas iFood disponíveis para vincular a este estabelecimento.");
      else {
        setSelectedStoreId(availableStores[0].id);
        toast.success(`${availableStores.length} loja(s) disponível(is) para este estabelecimento.`);
      }
    } catch (error) {
      toast.error(error?.message || "Não foi possível consultar as lojas iFood.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Configurações"
        title="Integrações"
        description="Conecte os canais externos liberados para a organização. Cada estabelecimento mantém suas próprias conexões; as credenciais são processadas somente no servidor."
        action={<Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Atualizar</Button>}
      />

      {loadError ? <ErrorState title="Não foi possível carregar as integrações." message={loadError} onRetry={load} /> : loading ? <LoadingState label="Carregando módulos e conexões…" /> : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {modules.map((item) => {
            const isIfood = item.providerKey === "ifood";
            const current = integrations.find((integration) => integration.provider_key === item.providerKey) || (isIfood ? ifood?.integration : null);
            const merchantId = current?.external_account_ref || current?.merchantId || "";
            const storeName = current?.display_name || current?.storeName || merchantId;
            const connected = Boolean(merchantId && current?.status === "configured");

            return (
              <section key={item.key} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Store className="h-5 w-5" aria-hidden="true" /></span>
                    <div className="min-w-0"><h2 className="font-medium">{item.name}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p></div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium ${item.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-secondary text-muted-foreground"}`}>{item.status === "active" ? "Liberado" : "Bloqueado"}</span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {connected ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /><span>Conectado: <strong className="text-foreground">{storeName}</strong></span></> : <><CircleAlert className="h-4 w-4" aria-hidden="true" /><span>{current?.status === "paused" ? "Conexão pausada" : "Nenhuma loja vinculada"}</span></>}
                </div>

                {isIfood && item.status === "active" && !connected && <div className="mt-4 space-y-3">
                  <Button type="button" size="sm" variant="outline" disabled={busy === "ifood-stores"} onClick={findIfoodStores}><RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy === "ifood-stores" ? "animate-spin" : ""}`} />{busy === "ifood-stores" ? "Buscando lojas…" : current?.status === "paused" ? "Buscar lojas para reconectar" : "Buscar lojas disponíveis"}</Button>
                  {stores.length > 0 && <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                    <select aria-label="Loja iFood para vincular" className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm" value={selectedStoreId} onChange={(event) => setSelectedStoreId(event.target.value)}>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select>
                    <Button type="button" size="sm" disabled={!selectedStoreId || busy === item.key} onClick={() => run(item.key, async () => { await connect({ data: { merchantId: selectedStoreId } }); setStores([]); setSelectedStoreId(""); })}><PlugZap className="mr-1.5 h-3.5 w-3.5" />Vincular loja</Button>
                  </div>}
                  {stores.length > 0 && <p className="text-[11px] leading-relaxed text-muted-foreground">Somente lojas disponíveis para este estabelecimento aparecem nesta lista.</p>}
                </div>}

                {isIfood && connected && <div className="mt-4 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={busy === item.key} onClick={() => run(item.key, () => check())}><RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy === item.key ? "animate-spin" : ""}`} />Testar conexão</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy === item.key} onClick={() => run(item.key, () => disconnect())}><Unplug className="mr-1.5 h-3.5 w-3.5" />Desconectar</Button>
                </div>}

                {!isIfood && <p className="mt-4 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Este conector ainda não está disponível para configuração.</p>}
                {isIfood && (ifood?.error || ifood?.integration?.lastError || current?.last_error) && <p className="mt-3 break-words text-xs text-rose-600">{ifood?.error || ifood?.integration?.lastError || current?.last_error}</p>}
                {isIfood && ifood?.credentialsConfigured === false && <p className="mt-3 rounded-lg border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">O aplicativo iFood ainda não está configurado no servidor.</p>}
                {item.status !== "active" && <Link to="/app/settings/subscription" className="mt-3 inline-flex text-xs font-medium text-primary hover:underline">Ver plano e módulos disponíveis</Link>}
              </section>
            );
          })}
        </div>
      )}

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex min-w-0 items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><CreditCard className="h-5 w-5" aria-hidden="true" /></span><div className="min-w-0"><h2 className="font-medium">Smart POS ConnectTEF</h2><p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">Gere o QR Code de vinculação e informe o Smart POS recebido no webhook. A configuração é isolada por estabelecimento.</p></div></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium ${smartPosStatus === "active" ? "bg-emerald-50 text-emerald-700" : "bg-secondary text-muted-foreground"}`}>{smartPosStatus === "active" ? "Liberado" : "Bloqueado"}</span></div>
        {smartPosStatus !== "active" && <p className="mt-4 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Este módulo não está liberado para sua organização. <Link to="/app/settings/subscription" className="font-medium text-primary hover:underline">Ver plano e módulos</Link></p>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="connecttef-document">CPF/CNPJ ConnectTEF</Label><Input id="connecttef-document" inputMode="numeric" value={smartPosDocument} onChange={(event) => setSmartPosDocument(event.target.value)} placeholder="Somente números" /></div>
          <div className="space-y-1.5"><Label htmlFor="connecttef-reference">Referência do terminal</Label><Input id="connecttef-reference" value={smartPosReference} onChange={(event) => setSmartPosReference(event.target.value)} placeholder="pdv-01" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="connecttef-smartpos">ID do Smart POS (opcional)</Label><Input id="connecttef-smartpos" value={smartPosId} onChange={(event) => setSmartPosId(event.target.value)} placeholder="Será preenchido pelo webhook de vinculação" /></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2"><Button type="button" disabled={busy === "connecttef" || !smartPosDocument.trim() || smartPosStatus !== "active"} onClick={() => run("connecttef", async () => { await saveSmartPos({ data: { documentoCliente: smartPosDocument, smartposId: smartPosId } }); const reference = `${smartPosReference.trim() || "mesaos"}-${Date.now()}`; const result = await generateSmartPosQr({ data: { documentoCliente: smartPosDocument, referencia: reference } }); if (!result?.qrCode) throw new Error("A ConnectTEF não retornou o campo qrCode. Confira a configuração da API Key e tente novamente."); setSmartPosQr(result.qrCode); setSmartPosWarning(result.warning || ""); })}>{busy === "connecttef" ? "Gerando QR Code…" : "Gerar QR Code"}</Button></div>
        {smartPosWarning && <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">{smartPosWarning}</p>}
        {smartPosQr && <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-4"><div className="max-w-full overflow-auto"><QRCodeSVG value={smartPosQr} size={190} includeMargin /></div><p className="text-center text-xs text-muted-foreground">Abra o ConnectTEF no Smart POS e escaneie este código.</p></div>}
      </section>
    </div>
  );
}
