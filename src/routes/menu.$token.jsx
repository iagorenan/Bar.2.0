import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bell, ReceiptText, Copy, QrCode } from "lucide-react";
import { toast } from "sonner";
import { getMenuSession, createTableOrder, requestService, requestTablePayment } from "@/lib/server/channels";
import { brl } from "@/lib/format";
import { appendPrintText, createPrintDocument, printWhenReady } from "@/lib/print-document";
import { isGooglePhotosShareUrl } from "@/lib/image-url";
import PublicMenu from "@/components/public/PublicMenu";
import ProductOptionsDialog from "@/components/pos/ProductOptionsDialog";
import { Button } from "@/components/ui/button";
import { QRCodeSVG } from "qrcode.react";

export const Route = createFileRoute("/menu/$token")({
  loader: ({ params }) => getMenuSession({ data: { token: params.token } }),
  component: TableMenuPage,
  head: () => ({ meta: [{ title: "Cardápio da mesa · MesaOS" }] }),
});

function TableMenuPage() {
  const data = Route.useLoaderData();
  const { token } = Route.useParams();
  const router = useRouter();
  const sendOrder = useServerFn(createTableOrder);
  const callService = useServerFn(requestService);
  const payTable = useServerFn(requestTablePayment);
  const [selected, setSelected] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("pix");
  const [splitCount, setSplitCount] = useState(1);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [pixPayload, setPixPayload] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [clock, setClock] = useState(null);

  useEffect(() => {
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let refreshing = false;
    const timer = window.setInterval(async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        await router.invalidate();
      } catch {
        // Keep the last loaded comanda visible if a refresh fails temporarily.
      } finally {
        refreshing = false;
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [router]);

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-6 text-center">
        <div className="max-w-sm">
          <h1 className="font-display text-2xl">Este QR Code não está ativo</h1>
          <p className="mt-2 text-sm text-muted-foreground">Peça à equipe uma nova identificação para esta mesa.</p>
        </div>
      </main>
    );
  }

  const { establishment, table, tab, products, categories, addonGroups, orders, calls } = data;
  const accent = establishment.primary_color || "#BC4A22";
  const people = Math.min(50, Math.max(1, Number(splitCount) || 1));
  const totalCents = Number(tab.dueCents || 0);
  const amountPerPersonCents = Math.floor(totalCents / people);
  const remainderCents = totalCents - amountPerPersonCents * people;

  const printProductionTicket = (product, options, order, existingWindow = null) => {
    const printWindow = existingWindow || window.open("", "_blank", "width=420,height=620");
    if (!printWindow) {
      toast.error("Pedido enviado, mas a impressão foi bloqueada. Permita pop-ups para imprimir automaticamente.");
      return;
    }
    printWhenReady(printWindow, { closeAfterPrint: true });
    const doc = createPrintDocument(printWindow, {
      title: `Produção ${order.code}`,
      styles: "body{font-family:Arial,sans-serif;width:280px;margin:16px;color:#111}h1{font-size:20px;margin:0 0 8px}p{margin:6px 0;font-size:13px}.item{border-top:1px solid #111;border-bottom:1px solid #111;padding:12px 0;margin:12px 0}.qty{font-size:24px;font-weight:700}.name{font-size:18px;font-weight:700}.meta{font-size:12px;color:#444}",
    });
    appendPrintText(doc, doc.body, "h1", establishment.name || "MesaOS");
    appendPrintText(doc, doc.body, "p", `Pedido ${order.code} · Mesa ${table.label}`);
    appendPrintText(doc, doc.body, "p", new Date().toLocaleString("pt-BR"));
    const item = doc.createElement("div");
    item.className = "item";
    doc.body.append(item);
    const quantity = appendPrintText(doc, item, "div", `${options.quantity}x `, "qty");
    appendPrintText(doc, quantity, "span", product.name, "name");
    if (options.addons?.length) appendPrintText(doc, item, "p", `Adicionais: ${options.addons.map((addon) => addon.name).join(", ")}`);
    if (options.notes) appendPrintText(doc, item, "p", `Obs.: ${options.notes}`);
    appendPrintText(doc, item, "p", `Setor: ${product.production_sector || "kitchen"}`, "meta");
  };

  const submitProduct = async (product, options) => {
    if (busy) return;
    setBusy(true);
    setError("");
    const printWindow = window.open("", "_blank", "width=420,height=620");
    try {
      const order = await sendOrder({ data: { token, items: [{ product_id: product.id, quantity: options.quantity, addons: options.addons.map((addon) => addon.name), notes: options.notes || undefined }] } });
      setSuccess(`${product.name} enviado para produção · pedido ${order.code}.`);
      if (printWindow) printProductionTicket(product, options, order, printWindow);
      await router.invalidate();
    } catch (submitError) {
      if (printWindow) printWindow.close();
      setError(submitError?.message || "Não foi possível enviar o produto para produção.");
    } finally {
      setBusy(false);
    }
  };

  const requestPayment = async () => {
    try {
      const result = await payTable({ data: { token, method: paymentMethod, splitCount: people } });
      setPixPayload(result.pixPayload || "");
      toast.success(paymentMethod === "pix" ? "Pix gerado. Aguardando confirmação da equipe." : "Solicitação enviada. O pagamento continua pendente até a conferência da equipe.");
      await router.invalidate();
    } catch (paymentError) { toast.error(paymentError?.message || "Não foi possível solicitar o pagamento."); }
  };

  const askFor = async (type) => {
    try {
      await callService({ data: { token, type } });
      toast.success(type === "bill" ? "A equipe foi avisada para levar a conta." : "A equipe foi chamada.");
      await router.invalidate();
    } catch (callError) {
      toast.error(callError?.message || "Não foi possível chamar a equipe.");
    }
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      <header className="border-b border-border bg-card">
        {establishment.banner_url && !isGooglePhotosShareUrl(establishment.banner_url) && <img src={establishment.banner_url} alt="" className="h-36 w-full object-cover sm:h-48" />}
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          {establishment.logo_url && !isGooglePhotosShareUrl(establishment.logo_url) ? (
            <img src={establishment.logo_url} alt="" className="h-12 w-12 rounded-xl object-cover" />
          ) : (
            <span className="grid h-12 w-12 place-items-center rounded-xl font-display text-lg text-white" style={{ backgroundColor: accent }}>
              {establishment.name.slice(0, 1)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl">{establishment.name}</h1>
            <p className="text-xs text-muted-foreground">Mesa {table.label} · Comanda {tab.code}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Em aberto</p>
            <p className="num text-sm font-medium">{brl(tab.dueCents)}</p>
          </div>
        </div>
        <div className="mx-auto grid max-w-3xl grid-cols-3 gap-2 border-t border-border px-4 py-3 text-center text-xs">
          <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total</p><p className="num mt-1 font-medium">{brl(tab.subtotalCents)}</p></div>
          <div><p className="text-[10px] uppercase tracking-wide text-emerald-700">Já pago</p><p className="num mt-1 font-medium text-emerald-700">{brl(tab.paidCents)}</p></div>
          <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo</p><p className="num mt-1 font-medium">{brl(tab.dueCents)}</p></div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4">
        <div className="my-4 flex gap-2">
          <Button variant="outline" className="flex-1 rounded-full" onClick={() => askFor("waiter")}>
            <Bell className="mr-2 h-4 w-4" /> Chamar equipe {calls.length > 0 ? `(${calls.length})` : ""}
          </Button>
          <Button variant="outline" className="flex-1 rounded-full" onClick={() => setPaymentOpen((open) => !open)}>
            <ReceiptText className="mr-2 h-4 w-4" /> Pagar comanda
          </Button>
        </div>

        {paymentOpen && <section className="mb-5 rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-medium">Pagar comanda</h2>
          <p className="mt-1 text-xs text-muted-foreground">Total da comanda: {brl(tab.subtotalCents)} · já recebido: {brl(tab.paidCents)} · saldo: {brl(tab.dueCents)}. Informe quantas pessoas vão dividir a conta.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs">Forma<select className="mt-1 w-full rounded-lg border bg-background p-2" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}><option value="pix">Pix</option><option value="credit">Cartão</option><option value="cash">Dinheiro</option></select></label>
            <label className="text-xs">Número de pessoas<input className="mt-1 w-full rounded-lg border bg-background p-2" type="number" min="1" max="50" value={splitCount} onChange={(e) => setSplitCount(e.target.value)} /></label>
          </div>
          <div className="mt-3 rounded-lg bg-secondary/60 px-3 py-3 text-sm">
            <div className="flex justify-between"><span>Valor por pessoa</span><strong className="num">{brl(amountPerPersonCents)}</strong></div>
            {people > 1 && remainderCents > 0 && <p className="mt-1 text-[11px] text-muted-foreground">A divisão exata deixa {brl(remainderCents)} de centavos residuais, ajustados na última pessoa.</p>}
          </div>
          <Button className="mt-3 w-full rounded-full" onClick={requestPayment}><QrCode className="mr-2 h-4 w-4" /> Solicitar pagamento de {brl(amountPerPersonCents)}</Button>
          {pixPayload && <div className="mt-3 rounded-lg bg-secondary p-3 text-xs"><p className="font-medium">Pix copia e cola (pendente)</p><div className="mt-2 flex justify-center rounded-lg bg-white p-3"><QRCodeSVG value={pixPayload} size={180} level="M" includeMargin /></div><code className="mt-2 block break-all">{pixPayload}</code><button className="mt-2 inline-flex items-center gap-1 underline" onClick={() => navigator.clipboard?.writeText(pixPayload)}><Copy className="h-3 w-3" /> Copiar código</button></div>}
        </section>}

        {success && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</p>}

        {orders.length > 0 && (
          <section className="mb-5 rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-medium">Pedidos desta comanda</h2>
            <ul className="mt-2 divide-y divide-border">
              {orders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <span className="min-w-0">
                    <span className="block">{order.code} · {order.items.map((item) => `${item.quantity}× ${item.name}`).join(", ")}</span>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] ${order.status === "READY" ? "bg-emerald-50 text-emerald-700" : order.status === "CANCELLED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>
                      {order.status === "READY" ? "Pronto para servir" : order.status === "CANCELLED" ? "Cancelado" : clock === null ? "Calculando previsão…" : (() => { const remaining = Math.max(0, new Date(order.created_date).getTime() + order.estimated_minutes * 60000 - clock); return remaining > 0 ? `Fica pronto em ${Math.ceil(remaining / 60000)} min · previsão ${new Date(clock + remaining).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Deve estar pronto em breve"; })()}
                    </span>
                  </span>
                  <span className="shrink-0">{brl(order.total_cents)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <PublicMenu categories={categories} products={products} onSelect={setSelected} accent={accent} />
      </div>

      {error && <p className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-md rounded-xl bg-destructive/10 px-4 py-3 text-xs text-destructive">{error}</p>}
      <ProductOptionsDialog product={selected} groups={addonGroups} onClose={() => setSelected(null)} onAdd={submitProduct} />
    </main>
  );
}
