import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Plus, Trash2, RefreshCw, Unplug, PlugZap, Store, CircleAlert } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { checkIfoodStore, connectIfoodStore, disconnectIfoodStore, getIfoodIntegration, getIfoodReviewSummary, getIfoodReviews, getIfoodReview, replyToIfoodReview, listIfoodStores, syncIfoodEvents } from "@/lib/server/ifood";
import { brl, centsToInput, toCents } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/delivery")({
  component: DeliveryPage,
  head: () => ({ meta: [{ title: "Delivery · MesaOS" }] }),
});

const emptyZone = { name: "", fee: "", minimum: "", eta: "" };

function DeliveryPage() {
  const { establishment, refresh } = useWorkspace();
  const [form, setForm] = useState(null);
  const [zones, setZones] = useState([]);
  const [saving, setSaving] = useState(false);
  const getIfoodState = useServerFn(getIfoodIntegration);
  const discoverIfoodStores = useServerFn(listIfoodStores);
  const connectStore = useServerFn(connectIfoodStore);
  const disconnectStore = useServerFn(disconnectIfoodStore);
  const checkStore = useServerFn(checkIfoodStore);
  const syncEvents = useServerFn(syncIfoodEvents);
  const loadReviewSummary = useServerFn(getIfoodReviewSummary);
  const loadReviews = useServerFn(getIfoodReviews);
  const loadReview = useServerFn(getIfoodReview);
  const sendReviewReply = useServerFn(replyToIfoodReview);
  const [ifood, setIfood] = useState(null);
  const [ifoodLoading, setIfoodLoading] = useState(true);
  const [ifoodLoadError, setIfoodLoadError] = useState("");
  const [ifoodStores, setIfoodStores] = useState([]);
  const [selectedIfoodStore, setSelectedIfoodStore] = useState("");
  const [ifoodClientId, setIfoodClientId] = useState("");
  const [ifoodClientSecret, setIfoodClientSecret] = useState("");
  const [ifoodBusy, setIfoodBusy] = useState(false);
  const [reviewSummary, setReviewSummary] = useState(null);
  const [ifoodReviews, setIfoodReviews] = useState([]);
  const [reviewReplies, setReviewReplies] = useState({});
  const [reviewDetails, setReviewDetails] = useState({});
  const [reviewPage, setReviewPage] = useState(1);

  useEffect(() => {
    if (!establishment) return;
    setForm({
      delivery_enabled: establishment.delivery_enabled !== false,
      pickup_enabled: establishment.pickup_enabled !== false,
      delivery_fee: centsToInput(establishment.delivery_fee_cents),
      minimum_order: centsToInput(establishment.minimum_order_cents),
      estimated_delivery_minutes: establishment.estimated_delivery_minutes || 40,
    });
    setZones(
      (establishment.delivery_zones || []).map((zone) => ({
        name: zone.name,
        fee: centsToInput(zone.fee_cents),
        minimum: centsToInput(zone.minimum_order_cents),
        eta: zone.eta_minutes || "",
      })),
    );
  }, [establishment]);

  useEffect(() => {
    if (!establishment?.id) return undefined;
    let active = true;
    setIfoodLoading(true);
    setIfoodLoadError("");
    getIfoodState()
      .then((data) => { if (active) setIfood(data); })
      .catch((error) => { if (active) setIfoodLoadError(error?.message || "Falha ao carregar a integração iFood."); })
      .finally(() => { if (active) setIfoodLoading(false); });
    return () => { active = false; };
  }, [establishment?.id, getIfoodState]);

  const retryIfood = async () => {
    setIfoodLoading(true);
    setIfoodLoadError("");
    try { setIfood(await getIfoodState()); }
    catch (error) { setIfoodLoadError(error?.message || "Falha ao carregar a integração iFood."); }
    finally { setIfoodLoading(false); }
  };

  if (!form) return <div className="space-y-5"><PageHeader eyebrow="Canal digital" title="Delivery" description="Configure regras de entrega, retirada e conexão com canais externos." /><LoadingState label="Carregando configurações do estabelecimento…" /></div>;

  const save = async () => {
    setSaving(true);
    try {
      await mesaApi.entities.Establishment.update(establishment.id, {
        delivery_enabled: form.delivery_enabled,
        pickup_enabled: form.pickup_enabled,
        delivery_fee_cents: toCents(form.delivery_fee),
        minimum_order_cents: toCents(form.minimum_order),
        estimated_delivery_minutes: Number(form.estimated_delivery_minutes) || 40,
        delivery_zones: zones
          .filter((zone) => zone.name.trim())
          .map((zone) => ({
            name: zone.name.trim(),
            fee_cents: toCents(zone.fee),
            minimum_order_cents: toCents(zone.minimum),
            eta_minutes: Number(zone.eta) || 0,
          })),
      });
      await refresh();
      toast.success("Regras de entrega salvas.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const link = `${window.location.origin}/r/${establishment.slug}`;
  const copyStorefrontLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link do cardápio copiado.");
    } catch {
      toast.error("Não foi possível copiar o link neste navegador.");
    }
  };

  const discoverStores = async () => {
    setIfoodBusy(true);
    try {
      const stores = await discoverIfoodStores({ data: { clientId: ifoodClientId, clientSecret: ifoodClientSecret } });
      setIfoodStores(stores);
      setSelectedIfoodStore(stores.find((store) => store.id === ifood?.integration?.merchantId)?.id || stores[0]?.id || "");
      toast.success(`${stores.length} loja(s) autorizada(s) encontrada(s).`);
    } catch (error) { toast.error(error?.message || "Não foi possível consultar as lojas do iFood."); } finally { setIfoodBusy(false); }
  };

  const linkIfoodStore = async () => {
    setIfoodBusy(true);
    try {
      const integration = await connectStore({ data: { merchantId: selectedIfoodStore, clientId: ifoodClientId, clientSecret: ifoodClientSecret } });
      setIfood((current) => ({ ...current, credentialsConfigured: true, integration }));
      setIfoodClientId("");
      setIfoodClientSecret("");
      setIfoodStores([]);
      toast.success("Loja iFood vinculada a este estabelecimento.");
    } catch (error) { toast.error(error?.message || "Não foi possível vincular a loja."); } finally { setIfoodBusy(false); }
  };

  const testIfoodStore = async () => {
    setIfoodBusy(true);
    try {
      const result = await checkStore();
      toast.success("Conexão iFood validada.");
      setIfood((current) => ({ ...current, storeStatus: result }));
    } catch (error) { toast.error(error?.message || "Falha ao validar a conexão iFood."); } finally { setIfoodBusy(false); }
  };

  const pullIfoodEvents = async () => {
    setIfoodBusy(true);
    try {
      const result = await syncEvents();
      const data = await getIfoodState();
      setIfood(data);
      toast.success(`${result.received} evento(s) processados; ${result.importedOrders || 0} novo(s) pedido(s) enviado(s) ao PDV.`);
    } catch (error) { toast.error(error?.message || "Falha ao sincronizar eventos iFood."); } finally { setIfoodBusy(false); }
  };

  const unlinkIfoodStore = async () => {
    setIfoodBusy(true);
    try {
      await disconnectStore();
      const data = await getIfoodState();
      setIfood(data);
      toast.success("Loja iFood desconectada.");
    } catch (error) { toast.error(error?.message || "Falha ao desconectar iFood."); } finally { setIfoodBusy(false); }
  };

  const refreshIfoodReviews = async (page = 1) => {
    setIfoodBusy(true);
    try {
      const [summary, result] = await Promise.all([loadReviewSummary(), loadReviews({ data: { page, pageSize: 10 } })]);
      setReviewSummary(summary);
      setIfoodReviews(Array.isArray(result) ? result : result?.reviews || result?.data || []);
      setReviewPage(page);
    } catch (error) { toast.error(error?.message || "Não foi possível carregar as avaliações do iFood."); }
    finally { setIfoodBusy(false); }
  };
  const toggleReviewDetails = async (review) => {
    if (reviewDetails[review.id]) return setReviewDetails((current) => { const next = { ...current }; delete next[review.id]; return next; });
    try { const result = await loadReview({ data: { reviewId: review.id } }); setReviewDetails((current) => ({ ...current, [review.id]: result })); }
    catch (error) { toast.error(error?.message || "Não foi possível abrir a avaliação."); }
  };
  const replyIfoodReview = async (review) => {
    const text = String(reviewReplies[review.id] || "").trim();
    if (text.length < 10 || text.length > 300) return toast.error("A resposta deve ter entre 10 e 300 caracteres.");
    setIfoodBusy(true);
    try { await sendReviewReply({ data: { reviewId: review.id, text } }); toast.success("Resposta enviada ao iFood."); setReviewReplies((current) => ({ ...current, [review.id]: "" })); await refreshIfoodReviews(reviewPage); }
    catch (error) { toast.error(error?.message || "Não foi possível responder à avaliação."); }
    finally { setIfoodBusy(false); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Canal digital"
        title="Delivery"
        description="Taxa, pedido mínimo e bairros são validados no servidor em cada pedido — o cliente não consegue alterar o valor da entrega."
        action={
            <Link to="/r/$slug" params={{ slug: establishment.slug }} target="_blank" className="rounded-full border border-border px-4 py-2 text-[12.5px]">
            abrir cardápio delivery
          </Link>
        }
      />

      <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-5">
        <div className="min-w-0"><p className="text-xs font-semibold text-primary">Sua loja online</p><h2 className="mt-1 font-display text-base font-semibold">Endereço do cardápio</h2><p className="mt-1 break-all text-sm text-muted-foreground">{link}</p></div>
        <div className="mt-4 flex shrink-0 flex-wrap gap-2 sm:mt-0">
          <a href={link} target="_blank" rel="noreferrer" className="rounded-full bg-primary px-3 py-2 text-[11px] text-primary-foreground">Abrir cardápio</a>
          <button onClick={copyStorefrontLink} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-[11px]">
            <Copy className="h-3 w-3" /> Copiar link para compartilhar
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-semibold text-primary">Canal parceiro</p><h2 className="mt-1 flex items-center gap-2 font-display text-base font-semibold"><PlugZap className="h-4 w-4 text-primary" aria-hidden="true" />Integração com iFood</h2><p className="text-sm text-muted-foreground">Conecte a loja autorizada, confira o status e receba eventos assinados.</p></div>
          {ifood?.integration && <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${ifood.integration.status === "configured" ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{ifood.integration.status === "configured" ? "Conectado" : "Pausado"}</span>}
        </div>
        {ifoodLoadError ? <div className="mt-4"><ErrorState title="Não foi possível carregar o estado do iFood." message={ifoodLoadError} onRetry={retryIfood} /></div> : ifoodLoading ? <div className="mt-4"><LoadingState label="Consultando integração iFood…" /></div> : ifood.integration?.status === "configured" ? (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/50 p-3">
              <div className="flex items-center gap-2"><Store className="h-4 w-4 text-muted-foreground" /><div><p className="text-[12px] font-medium">{ifood.integration.storeName}</p><p className="text-[10px] text-muted-foreground">ID {ifood.integration.merchantId}</p></div></div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={ifoodBusy} onClick={testIfoodStore}><RefreshCw className="mr-1 h-3.5 w-3.5" /> Testar conexão</Button>
                <Button size="sm" variant="outline" disabled={ifoodBusy} onClick={pullIfoodEvents}>Sincronizar eventos</Button>
                <Button size="sm" variant="ghost" disabled={ifoodBusy} onClick={unlinkIfoodStore}><Unplug className="mr-1 h-3.5 w-3.5" /> Desconectar</Button>
              </div>
            </div>
            {ifood.integration.lastSyncAt && <p className="mt-2 text-[10px] text-muted-foreground">Última verificação: {new Date(ifood.integration.lastSyncAt).toLocaleString("pt-BR")}</p>}
            {ifood.storeStatus?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{ifood.storeStatus.map((item) => <span key={`${item.operation}:${item.salesChannel}`} className={`rounded-full px-2 py-1 text-[10px] ${item.available ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{item.operation}: {item.available ? "disponível" : item.state}</span>)}</div>}
            <div className="mt-4"><h3 className="text-[11px] font-medium">Eventos recebidos</h3>{ifood.events?.length ? <ul className="mt-2 divide-y divide-border">{ifood.events.map((event) => <li key={event.id} className="flex items-center justify-between gap-3 py-2 text-[10px]"><span className="font-medium">{event.type}</span><span className="text-muted-foreground">{event.orderId ? `Pedido ${event.orderId} · ` : ""}{new Date(event.createdAt).toLocaleString("pt-BR")}</span></li>)}</ul> : <p className="mt-2 text-[10px] text-muted-foreground">Nenhum evento importado ainda. Os eventos são guardados com segurança antes de confirmar o recebimento ao iFood.</p>}</div>
            <p className="mt-3 rounded-lg bg-amber-50 p-2 text-[10px] text-amber-900">Pedidos novos são importados como pendentes. Confirme, prepare e marque como pronto no MesaOS; o status só é sincronizado quando o iFood confirma o evento. Cancelamentos externos ainda precisam ser tratados pelo fluxo próprio de motivos.</p>
            <p className="mt-3 break-all text-[10px] text-muted-foreground">Webhook centralizado: {typeof window === "undefined" ? "" : `${window.location.origin}${ifood.webhookPath}`}</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-[11px] text-muted-foreground">Informe as credenciais do aplicativo iFood autorizado para esta organização. Elas serão criptografadas e usadas apenas neste estabelecimento.</p>
            {!ifood?.credentialStorageReady && <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">O servidor ainda não está preparado para armazenar credenciais isoladas. Configure IFOOD_CREDENTIALS_ENCRYPTION_KEY.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor="ifood-client-id">Client ID</Label><Input id="ifood-client-id" autoComplete="off" value={ifoodClientId} onChange={(event) => setIfoodClientId(event.target.value)} /></div>
              <div><Label htmlFor="ifood-client-secret">Client Secret</Label><Input id="ifood-client-secret" type="password" autoComplete="new-password" value={ifoodClientSecret} onChange={(event) => setIfoodClientSecret(event.target.value)} /></div>
            </div>
            <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" disabled={ifoodBusy || !ifood.credentialStorageReady || !ifoodClientId.trim() || !ifoodClientSecret.trim()} onClick={discoverStores}><RefreshCw className="mr-1 h-3.5 w-3.5" /> Buscar lojas autorizadas</Button>
              {ifoodStores.length > 0 && <><select value={selectedIfoodStore} onChange={(event) => setSelectedIfoodStore(event.target.value)} className="h-9 min-w-52 rounded-md border border-border bg-background px-2 text-xs">{ifoodStores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select><Button size="sm" disabled={ifoodBusy || !selectedIfoodStore} onClick={linkIfoodStore}>Vincular loja</Button></>}
              <a className="text-[10px] text-primary underline" href="https://developer.ifood.com.br/pt-BR/docs/getting-started/first-steps/create-app" target="_blank" rel="noreferrer">Criar app centralizado</a>
              <a className="text-[10px] text-primary underline" href="https://developer.ifood.com.br/pt-BR/docs/getting-started/first-steps/request-access" target="_blank" rel="noreferrer">Como liberar acesso</a>
            </div>
          </div>
        )}
      </section>

      {ifood?.integration?.status === "configured" && ifood.credentialsConfigured && <section className="mb-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-[13px] font-medium">Avaliações do iFood</h2><p className="text-[11px] text-muted-foreground">Consulte a nota e responda avaliações pendentes desta loja.</p></div>
          <div className="flex items-center gap-2">{reviewSummary && <span className="text-[11px] text-muted-foreground">Nota {reviewSummary.score ?? "—"} · {reviewSummary.validReviewsCount ?? reviewSummary.totalReviewsCount ?? 0} avaliações</span>}<Button size="sm" variant="outline" disabled={ifoodBusy || !ifood?.credentialStorageReady} onClick={() => refreshIfoodReviews(1)}>Carregar avaliações</Button></div>
        </div>
        {ifoodReviews.length > 0 && <div className="mt-3 divide-y divide-border">{ifoodReviews.map((review) => <article key={review.id} className="py-3">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[12px] font-medium">{review.customerName || review.customer?.name || "Cliente"} · {review.score ?? review.rating ?? "—"}/5</p><p className="mt-1 text-[11px] text-foreground/80">{review.comment || review.text || "Sem comentário"}</p><p className="mt-1 text-[10px] text-muted-foreground">{review.status} {review.createdAt ? `· ${new Date(review.createdAt).toLocaleDateString("pt-BR")}` : ""}</p></div><Button size="sm" variant="ghost" onClick={() => toggleReviewDetails(review)}>Detalhes</Button></div>
          {reviewDetails[review.id] && <pre className="mt-2 max-h-40 overflow-auto rounded bg-muted p-2 text-[10px]">{JSON.stringify(reviewDetails[review.id], null, 2)}</pre>}
          {String(review.status).toUpperCase() === "NOT_REPLIED" && <div className="mt-2 flex flex-col gap-2 sm:flex-row"><textarea aria-label="Resposta à avaliação" maxLength={300} rows={2} value={reviewReplies[review.id] || ""} onChange={(event) => setReviewReplies((current) => ({ ...current, [review.id]: event.target.value }))} placeholder="Escreva uma resposta (10–300 caracteres)" className="min-w-0 flex-1 rounded-md border border-border bg-background p-2 text-xs"/><Button size="sm" disabled={ifoodBusy || (reviewReplies[review.id] || "").trim().length < 10} onClick={() => replyIfoodReview(review)}>Responder</Button></div>}
        </article>)}</div>}
        {ifoodReviews.length > 0 && <div className="mt-2 flex justify-end gap-2"><Button size="sm" variant="outline" disabled={ifoodBusy || reviewPage <= 1} onClick={() => refreshIfoodReviews(reviewPage - 1)}>Anterior</Button><span className="self-center text-[10px] text-muted-foreground">Página {reviewPage}</span><Button size="sm" variant="outline" disabled={ifoodBusy || ifoodReviews.length < 10} onClick={() => refreshIfoodReviews(reviewPage + 1)}>Próxima</Button></div>}
      </section>}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
          <p className="text-xs font-semibold text-primary">Preferências da loja</p><h2 className="mt-1 font-display text-base font-semibold">Modalidades</h2>
          <div className="mt-3 space-y-2">
            {[
              ["delivery_enabled", "Aceitar entrega"],
              ["pickup_enabled", "Aceitar retirada no balcão"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-[12.5px] ${
                  form[key] ? "border-primary bg-primary/5" : "border-border text-muted-foreground"
                }`}
              >
                {label}
                <span className="text-[10px] uppercase tracking-[0.12em]">{form[key] ? "ativo" : "inativo"}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Taxa padrão (R$)</Label>
              <Input value={form.delivery_fee} onChange={(event) => setForm({ ...form, delivery_fee: event.target.value })} inputMode="decimal" />
            </div>
            <div className="space-y-1.5">
              <Label>Pedido mínimo (R$)</Label>
              <Input value={form.minimum_order} onChange={(event) => setForm({ ...form, minimum_order: event.target.value })} inputMode="decimal" />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>Tempo estimado (min)</Label>
              <Input
                type="number"
                value={form.estimated_delivery_minutes}
                onChange={(event) => setForm({ ...form, estimated_delivery_minutes: event.target.value })}
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-xs font-semibold text-primary">Área de atendimento</p><h2 className="mt-1 font-display text-base font-semibold">Bairros atendidos</h2></div>
            <button onClick={() => setZones((prev) => [...prev, { ...emptyZone }])} className="inline-flex items-center gap-1 text-[11px] text-primary">
              <Plus className="h-3 w-3" /> adicionar
            </button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Se você cadastrar bairros, o pedido só é aceito para os bairros da lista, usando a taxa de cada um.
          </p>
          <div className="mt-3 space-y-2">
            {zones.length === 0 && <p className="text-[12px] text-muted-foreground">Nenhum bairro cadastrado — vale a taxa padrão para toda a cidade.</p>}
            {zones.map((zone, index) => (
              <div key={index} className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[minmax(0,1.4fr)_0.8fr_0.8fr_auto]">
                <Input
                  value={zone.name}
                  onChange={(event) => setZones((prev) => prev.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))}
                  placeholder="Centro"
                  className="h-8 text-[12px]"
                />
                <Input
                  value={zone.fee}
                  onChange={(event) => setZones((prev) => prev.map((item, i) => (i === index ? { ...item, fee: event.target.value } : item)))}
                  placeholder="taxa"
                  className="h-8 text-[12px]"
                  inputMode="decimal"
                />
                <Input
                  value={zone.minimum}
                  onChange={(event) => setZones((prev) => prev.map((item, i) => (i === index ? { ...item, minimum: event.target.value } : item)))}
                  placeholder="mínimo"
                  className="h-8 text-[12px]"
                  inputMode="decimal"
                />
                <button
                  onClick={() => setZones((prev) => prev.filter((_, i) => i !== index))}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10.5px] text-muted-foreground">
            Pedido mínimo atual: {brl(toCents(form.minimum_order))} · taxa padrão {brl(toCents(form.delivery_fee))}
          </p>
        </section>
      </div>

      <div className="flex justify-end">
        <Button className="w-full rounded-xl sm:w-auto" onClick={save} disabled={saving}>
          {saving ? "Salvando…" : "Salvar configurações"}
        </Button>
      </div>
    </div>
  );
}
