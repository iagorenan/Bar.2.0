import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ShoppingBag, X, Bike, Check } from "lucide-react";
import { getStorefront, createDeliveryOrder } from "@/lib/server/channels";
import { brl, toCents } from "@/lib/format";
import { isGooglePhotosShareUrl } from "@/lib/image-url";
import { useCart } from "@/lib/useCart";
import PublicMenu from "@/components/public/PublicMenu";
import ProductOptionsDialog from "@/components/pos/ProductOptionsDialog";

const normalizeNeighborhood = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

export const Route = createFileRoute("/r/$slug")({
  loader: ({ params }) => getStorefront({ data: { slug: params.slug } }),
  component: StorefrontPage,
  head: () => ({ meta: [{ title: "Cardápio e delivery · MesaOS" }] }),
});

function StorefrontPage() {
  const data = Route.useLoaderData();
  const submitOrder = useServerFn(createDeliveryOrder);
  const cart = useCart();
  const [selected, setSelected] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [form, setForm] = useState({
    deliveryType: data?.establishment?.delivery_enabled === false ? "pickup" : "delivery",
    customerName: "",
    customerPhone: "",
    address: "",
    neighborhood: "",
    paymentMethod: "pix",
    notes: "",
  });

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
        <div>
          <h1 className="font-display text-2xl">Loja não encontrada</h1>
          <p className="mt-2 text-sm text-muted-foreground">Este endereço não está ativo.</p>
        </div>
      </div>
    );
  }

  const { establishment, categories, products, addonGroups } = data;
  const accent = establishment.primary_color || "#BC4A22";
  const selectedZone = (establishment.delivery_zones || []).find((zone) => normalizeNeighborhood(zone.name) === normalizeNeighborhood(form.neighborhood));
  const deliveryFee = selectedZone ? Number(selectedZone.fee_cents || 0) : Number(establishment.delivery_fee_cents || 0);
  const effectiveDeliveryFee = form.deliveryType === "delivery" ? deliveryFee : 0;
  const total = cart.subtotal + effectiveDeliveryFee;

  const send = async () => {
    setError("");
    if (!form.customerName.trim() || form.customerPhone.trim().length < 8) {
      setError("Informe seu nome e um telefone para contato.");
      return;
    }
    if (form.deliveryType === "delivery" && !form.address.trim()) {
      setError("Informe o endereço de entrega.");
      return;
    }
    setSending(true);
    try {
      const order = await submitOrder({
        data: {
          slug: establishment.slug,
          items: cart.lines.map((line) => ({
            product_id: line.product_id,
            quantity: line.quantity,
            addons: line.addons.map((a) => a.name),
            notes: line.notes || undefined,
          })),
          deliveryType: form.deliveryType,
          neighborhood: form.neighborhood || undefined,
          address: form.address || undefined,
          customerName: form.customerName.trim(),
          customerPhone: form.customerPhone.trim(),
          paymentMethod: form.paymentMethod,
          notes: form.notes || undefined,
        },
      });
      setResult(order);
      cart.clear();
      setSheetOpen(false);
    } catch (submitError) {
      setError(submitError?.message || "Não foi possível enviar o pedido.");
    } finally {
      setSending(false);
    }
  };

  if (result) {
    return (
      <div className="min-h-screen bg-background px-5 py-16">
        <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-7 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full" style={{ backgroundColor: accent }}>
            <Check className="h-6 w-6 text-white" />
          </span>
          <h1 className="mt-4 font-display text-2xl">Pedido {result.code} enviado</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            {establishment.name} recebeu seu pedido. O pagamento em {result.paymentLabel || "Pix/cartão"} é confirmado
            pela loja no recebimento.
          </p>
          <p className="num mt-3 font-display text-xl">{brl(result.totalCents)}</p>
          <Link
            to="/pedido/$token"
            params={{ token: result.accessToken }}
            className="mt-6 inline-flex rounded-full px-5 py-2.5 text-[13px] text-white"
            style={{ backgroundColor: accent }}
          >
            Acompanhar pedido
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="relative h-44 w-full overflow-hidden sm:h-60">
        {establishment.banner_url && !isGooglePhotosShareUrl(establishment.banner_url) ? (
          <img src={establishment.banner_url} alt={establishment.name} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full" style={{ background: `linear-gradient(135deg, ${accent}, #1c1917)` }} />
        )}
      </div>

      <div className="mx-auto mt-4 w-full max-w-3xl px-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start gap-3">
            {establishment.logo_url && !isGooglePhotosShareUrl(establishment.logo_url) ? (
              <img src={establishment.logo_url} alt="" className="h-14 w-14 rounded-xl object-cover" />
            ) : (
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl font-display text-xl text-white" style={{ backgroundColor: accent }}>
                {establishment.name.slice(0, 1)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl leading-tight">{establishment.name}</h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] ${
                    establishment.is_open ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {establishment.is_open ? "aberto" : "fechado"}
                </span>
              </div>
              {establishment.description && (
                <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{establishment.description}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Bike className="h-3 w-3" /> {brl(establishment.delivery_fee_cents)} · ~{establishment.estimated_delivery_minutes} min
                </span>
                {establishment.minimum_order_cents > 0 && <span>mínimo {brl(establishment.minimum_order_cents)}</span>}
                {establishment.opening_hours && <span>{establishment.opening_hours}</span>}
              </div>
              {establishment.address_line && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {establishment.address_line}
                  {establishment.city ? ` · ${establishment.city}` : ""}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5">
          <PublicMenu categories={categories} products={products} onSelect={setSelected} accent={accent} />
        </div>
      </div>

      {cart.count > 0 && (
        <button
          onClick={() => setSheetOpen(true)}
          className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-full px-5 py-3.5 text-white shadow-lg"
          style={{ backgroundColor: accent }}
        >
          <span className="inline-flex items-center gap-2 text-[13px]">
            <ShoppingBag className="h-4 w-4" /> {cart.count} {cart.count === 1 ? "item" : "itens"}
          </span>
          <span className="num text-[13.5px]">{brl(cart.subtotal)}</span>
        </button>
      )}

      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-background p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl">Seu pedido</h2>
              <button onClick={() => setSheetOpen(false)} className="grid h-8 w-8 place-items-center rounded-full border border-border">
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="mt-4 divide-y divide-border/70">
              {cart.lines.map((line) => (
                <li key={line.key} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium">{line.name}</p>
                    {line.addons.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">+ {line.addons.map((a) => a.name).join(", ")}</p>
                    )}
                    {line.notes && <p className="text-[11px] italic text-muted-foreground">“{line.notes}”</p>}
                    <div className="mt-1 flex items-center gap-2">
                      <button onClick={() => cart.setQuantity(line.key, line.quantity - 1)} className="h-6 w-6 rounded-full border border-border text-xs">
                        −
                      </button>
                      <span className="num text-[12px]">{line.quantity}</span>
                      <button onClick={() => cart.setQuantity(line.key, line.quantity + 1)} className="h-6 w-6 rounded-full border border-border text-xs">
                        +
                      </button>
                    </div>
                  </div>
                  <span className="num text-[12.5px]">
                    {brl((line.unit_price_cents + line.addons.reduce((s, a) => s + a.price_cents, 0)) * line.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {[
                  ["delivery", "Entrega", establishment.delivery_enabled],
                  ["pickup", "Retirada", establishment.pickup_enabled],
                ].map(([key, label, enabled]) =>
                  enabled === false ? null : (
                    <button
                      key={key}
                      onClick={() => setForm((prev) => ({ ...prev, deliveryType: key }))}
                      className={`rounded-xl border px-3 py-2 text-[12.5px] ${
                        form.deliveryType === key ? "border-foreground bg-secondary/60" : "border-border text-muted-foreground"
                      }`}
                    >
                      {label}
                    </button>
                  ),
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={form.customerName}
                  onChange={(event) => setForm({ ...form, customerName: event.target.value })}
                  placeholder="Seu nome"
                  className="h-10 rounded-lg border border-border bg-card px-3 text-[12.5px] outline-none focus:border-foreground/30"
                />
                <input
                  value={form.customerPhone}
                  onChange={(event) => setForm({ ...form, customerPhone: event.target.value })}
                  placeholder="WhatsApp com DDD"
                  className="h-10 rounded-lg border border-border bg-card px-3 text-[12.5px] outline-none focus:border-foreground/30"
                  inputMode="tel"
                />
                {form.deliveryType === "delivery" && (
                  <>
                    <input
                      value={form.address}
                      onChange={(event) => setForm({ ...form, address: event.target.value })}
                      placeholder="Rua, número, complemento"
                      className="h-10 rounded-lg border border-border bg-card px-3 text-[12.5px] outline-none focus:border-foreground/30 sm:col-span-2"
                    />
                    <input
                      value={form.neighborhood}
                      onChange={(event) => setForm({ ...form, neighborhood: event.target.value })}
                      placeholder="Bairro"
                      className="h-10 rounded-lg border border-border bg-card px-3 text-[12.5px] outline-none focus:border-foreground/30"
                    />
                  </>
                )}
                <select
                  value={form.paymentMethod}
                  onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}
                  className="h-10 rounded-lg border border-border bg-card px-3 text-[12.5px]"
                >
                  {establishment.payment_pix_enabled && <option value="pix">Pix</option>}
                  {establishment.payment_card_enabled && <option value="credit">Cartão de crédito</option>}
                  {establishment.payment_card_enabled && <option value="debit">Cartão de débito</option>}
                  {establishment.payment_cash_enabled && <option value="cash">Dinheiro na entrega</option>}
                </select>
              </div>

              <input
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                placeholder="Observação do pedido (troco, sem cebola…)"
                className="h-10 w-full rounded-lg border border-border bg-card px-3 text-[12.5px] outline-none focus:border-foreground/30"
              />

              <div className="rounded-xl bg-secondary/50 px-3 py-2.5 text-[12px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="num">{brl(cart.subtotal)}</span>
                </div>
                <div className="mt-1 flex justify-between text-muted-foreground">
                  <span>Entrega</span>
                  <span className="num">{brl(effectiveDeliveryFee)}</span>
                </div>
                <div className="mt-1.5 flex justify-between border-t border-border pt-1.5 font-medium">
                  <span>Total</span>
                  <span className="num">{brl(total)}</span>
                </div>
              </div>

              {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive">{error}</p>}

              <button
                onClick={send}
                disabled={sending || cart.lines.length === 0 || !establishment.is_open || (form.deliveryType === "delivery" && establishment.delivery_enabled === false) || (form.deliveryType === "pickup" && establishment.pickup_enabled === false)}
                className="w-full rounded-full py-3 text-[13px] font-medium text-white disabled:opacity-60"
                style={{ backgroundColor: accent }}
              >
                {sending ? "Enviando…" : `Enviar pedido · ${brl(total)}`}
              </button>
              <p className="pb-2 text-center text-[10px] text-muted-foreground">
                Pagamento em dinheiro ou cartão na entrega é confirmado pela loja. Pix é conferido no recebimento.
              </p>
            </div>
          </div>
        </div>
      )}

      <ProductOptionsDialog
        product={selected}
        groups={addonGroups}
        onClose={() => setSelected(null)}
        onAdd={(product, options) => cart.add(product, options)}
      />
    </div>
  );
}
