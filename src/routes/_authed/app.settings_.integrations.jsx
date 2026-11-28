import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PlugZap, RefreshCw, Unplug, CreditCard } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QRCodeSVG } from "qrcode.react";
import { generateSmartPosQrCode, saveSmartPosConfig } from "@/lib/server/connecttef";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace";
import { getIfoodIntegration, listIfoodStores, connectIfoodStore, disconnectIfoodStore, checkIfoodStore } from "@/lib/server/ifood";
import { listAvailableModules } from "@/lib/server/modules";

export const Route = createFileRoute("/_authed/app/settings_/integrations")({ component: IntegrationsPage, head: () => ({ meta: [{ title: "Integrações · MesaOS" }] }) });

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
  const [smartPosDocument, setSmartPosDocument] = useState("");
  const [smartPosReference, setSmartPosReference] = useState("");
  const [smartPosQr, setSmartPosQr] = useState("");
  const [smartPosWarning, setSmartPosWarning] = useState("");
  const [smartPosId, setSmartPosId] = useState("");
  const [stores, setStores] = useState([]);
  const [busy, setBusy] = useState("");
  const [ifood, setIfood] = useState(null);
  useEffect(() => {
    setSmartPosDocument((current) => current || organization?.connecttef_document || establishment?.connecttef_document || "");
    setSmartPosId((current) => current || establishment?.connecttef_smartpos_id || "");
  }, [establishment?.id, establishment?.connecttef_document, establishment?.connecttef_smartpos_id, organization?.connecttef_document]);
  const alwaysVisibleIntegrations = [
    { key: "integration:ifood", providerKey: "ifood", name: "iFood", description: "Pedidos, eventos e status da loja iFood." },
    { key: "integration:uber_eats", providerKey: "uber_eats", name: "Uber Eats", description: "Conexão com o Uber Eats." },
    { key: "integration:99food", providerKey: "99food", name: "99Food", description: "Conexão com o 99Food." },
  ];

  const load = async () => {
    try {
      const available = await getModules().catch(() => []);
      const state = await getIfood().catch(() => null);
      const byKey = new Map((available || []).map((item) => [item.key, item]));
      const visible = alwaysVisibleIntegrations.map((item) => ({ ...item, ...(byKey.get(item.key) || {}), status: byKey.get(item.key)?.status || "locked" }));
      setModules(visible);
      setIfood(state);
    } catch (error) { toast.error(error?.message || "Não foi possível carregar as integrações."); }
  };
  useEffect(() => { load(); }, []);

  const run = async (key, action) => {
    setBusy(key);
    try { await action(); await load(); await refresh(); toast.success("Integração atualizada."); }
    catch (error) { toast.error(error?.message || "Não foi possível concluir a operação."); }
    finally { setBusy(""); }
  };

  const connectIfood = async () => {
    const found = await getStores();
    setStores(found);
    if (!found.length) throw new Error("Nenhuma loja iFood autorizada para o aplicativo MesaOS.");
    if (found.length === 1) return connect({ data: { merchantId: found[0].id } });
    const selected = window.prompt(`Escolha o ID da loja:\n${found.map((item) => `${item.id} — ${item.name}`).join("\n")}`, found[0].id);
    if (selected) return connect({ data: { merchantId: selected } });
  };

  return <div><PageHeader eyebrow="Configurações" title="Integrações" description="Conecte os canais externos liberados pelo administrador do MesaOS. As credenciais são processadas somente no servidor." />
    <div className="grid gap-3 md:grid-cols-2">
      {modules.map((item) => {
        const current = integrations.find((integration) => integration.provider_key === item.providerKey);
        const isIfood = item.providerKey === "ifood";
        return <section key={item.key} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{item.name}</p><p className="mt-1 text-xs text-muted-foreground">{item.description}</p></div><span className={`rounded-full px-2 py-1 text-[10px] ${item.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-secondary text-muted-foreground"}`}>{item.status === "active" ? "liberado" : "bloqueado"}</span></div>
          <p className="mt-4 text-xs text-muted-foreground">Status: <strong>{current?.status || "não conectado"}</strong>{current?.display_name ? ` · ${current.display_name}` : ""}</p>
          <div className="mt-4 flex flex-wrap gap-2">{isIfood && item.status === "active" && !current?.external_account_ref && <Button size="sm" className="rounded-full" disabled={busy === item.key} onClick={() => run(item.key, connectIfood)}><PlugZap className="mr-1 h-3.5 w-3.5" />Conectar loja</Button>}{isIfood && current?.external_account_ref && <><Button size="sm" variant="outline" className="rounded-full" disabled={busy === item.key} onClick={() => run(item.key, () => check())}><RefreshCw className="mr-1 h-3.5 w-3.5" />Testar conexão</Button><Button size="sm" variant="outline" className="rounded-full" disabled={busy === item.key} onClick={() => run(item.key, () => disconnect())}><Unplug className="mr-1 h-3.5 w-3.5" />Desconectar</Button></>}{!isIfood && <span className="text-xs text-muted-foreground">Conector em homologação.</span>}</div>
          {isIfood && ifood?.integration?.lastError && <p className="mt-3 text-xs text-rose-600">{ifood.integration.lastError}</p>}
        </section>;
      })}
    </div>
    {stores.length > 1 && <p className="mt-4 text-xs text-muted-foreground">Foram encontradas {stores.length} lojas autorizadas. Reabra a conexão para escolher outra loja.</p>}
    <section className="mt-4 rounded-xl border border-border bg-card p-4 md:max-w-2xl">
      <div className="flex items-start gap-3"><CreditCard className="mt-0.5 h-5 w-5 text-primary" /><div><h2 className="font-medium">Smart POS ConnectTEF</h2><p className="mt-1 text-xs text-muted-foreground">Gere o QR Code de vinculação e informe o Smart POS recebido no webhook.</p></div></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>CPF/CNPJ ConnectTEF</Label><Input value={smartPosDocument} onChange={(event) => setSmartPosDocument(event.target.value)} placeholder="Somente números" /></div>
        <div className="space-y-1.5"><Label>Referência</Label><Input value={smartPosReference} onChange={(event) => setSmartPosReference(event.target.value)} placeholder="pdv-01" /></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2"><Button className="rounded-full" disabled={busy === "connecttef" || !smartPosDocument.trim()} onClick={() => run("connecttef", async () => { await saveSmartPos({ data: { documentoCliente: smartPosDocument, smartposId: smartPosId } }); const reference = `${smartPosReference.trim() || "mesaos"}-${Date.now()}`; const result = await generateSmartPosQr({ data: { documentoCliente: smartPosDocument, referencia: reference } }); if (!result?.qrCode) throw new Error("A ConnectTEF não retornou o campo qrCode. Confira a configuração da API Key e tente novamente."); setSmartPosQr(result.qrCode); setSmartPosWarning(result.warning || ""); })}>Gerar QR Code</Button><Input className="max-w-xs" value={smartPosId} onChange={(event) => setSmartPosId(event.target.value)} placeholder="smartposId recebido pelo webhook" /></div>
      {smartPosWarning && <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11.5px] text-amber-900">{smartPosWarning}</p>}
      {smartPosQr && <div className="mt-4 flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-4"><QRCodeSVG value={smartPosQr} size={190} includeMargin /><p className="text-center text-xs text-muted-foreground">Abra o ConnectTEF no Smart POS e escaneie este código.</p></div>}
    </section>
  </div>;
}
