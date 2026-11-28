import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Check, Printer } from "lucide-react";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { useCart } from "@/lib/useCart";
import { createStaffOrder, registerPayment } from "@/lib/server/workspace";
import { brl, callLabel, centsToInput, methodLabel, toCents } from "@/lib/format";
import { printReceipt } from "@/lib/print-receipt";
import PageHeader from "@/components/common/PageHeader";
import CartPanel from "@/components/pos/CartPanel";
import ProductOptionsDialog from "@/components/pos/ProductOptionsDialog";

export const Route = createFileRoute("/_authed/app/pos")({
  component: PosPage,
  validateSearch: (search) => ({ table: search.table || undefined }),
  head: () => ({ meta: [{ title: "PDV · MesaOS" }] }),
});

function PosPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const cart = useCart();
  const createOrder = useServerFn(createStaffOrder);
  const receive = useServerFn(registerPayment);

  const [categoryId, setCategoryId] = useState("all");
  const [term, setTerm] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [tableId, setTableId] = useState(search.table || "");
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState("pix");
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ["pos-catalog", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const [products, categories, groups, tables] = await Promise.all([
        mesaApi.entities.Product.filter({ establishment_id: establishmentId, available: true }),
        mesaApi.entities.Category.filter({ establishment_id: establishmentId, active: true }),
        mesaApi.entities.AddonGroup.filter({ establishment_id: establishmentId, active: true }),
        mesaApi.entities.DiningTable.filter({ establishment_id: establishmentId }),
      ]);
      return { products, categories, groups, tables };
    },
  });

  const products = useMemo(() => {
    const list = data?.products || [];
    const byCategory = categoryId === "all" ? list : list.filter((p) => p.category_id === categoryId);
    const needle = term.trim().toLowerCase();
    return needle ? byCategory.filter((p) => p.name.toLowerCase().includes(needle)) : byCategory;
  }, [data, categoryId, term]);

  const { data: serviceCalls = [] } = useQuery({
    queryKey: ["pos-service-calls", establishmentId],
    enabled: Boolean(establishmentId),
    refetchInterval: 5000,
    queryFn: async () => {
      const page = await mesaApi.entities.ServiceCall.filter(
        { establishment_id: establishmentId, status: { $in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } },
        { sort: "-created_date", limit: 20 },
      );
      return page.items;
    },
  });

  const dismissCall = async (call) => {
    try {
      await mesaApi.entities.ServiceCall.update(call.id, { status: "COMPLETED" });
      queryClient.invalidateQueries({ queryKey: ["pos-service-calls", establishmentId] });
      toast.success(`Atendimento da Mesa ${call.table_label || ""} finalizado.`);
    } catch (error) {
      toast.error(error?.message || "Não foi possível finalizar o atendimento.");
    }
  };

  const discountCents = Math.min(toCents(discount), cart.subtotal);
  const total = cart.subtotal - discountCents;

  const finish = async () => {
    if (cart.lines.length === 0) return toast.error("A comanda está vazia.");
    setSaving(true);
    try {
      const order = await createOrder({
        data: {
          channel: "POS",
          tableId: tableId || undefined,
          deliveryType: tableId ? "dine_in" : "pickup",
          items: cart.lines.map((line) => ({
            product_id: line.product_id,
            quantity: line.quantity,
            addons: line.addons.map((a) => a.name),
            notes: line.notes || undefined,
          })),
          discountCents,
          paymentMethod: method,
        },
      });

      try {
        await receive({ data: { orderId: order.id, amountCents: order.totalCents, method } });
        toast.success(`Venda ${order.code} registrada e paga.`);
        printReceipt({ establishment, order, method, lines: cart.lines });
      } catch (paymentError) {
        toast.warning(
          `Venda ${order.code} registrada, mas o pagamento ficou pendente: ${paymentError?.message || "registre em Pagamentos."}`,
        );
      }

      cart.clear();
      setDiscount("");
      queryClient.invalidateQueries({ queryKey: ["pos-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
    } catch (error) {
      toast.error(error?.message || "Não foi possível registrar a venda.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Venda rápida"
        title="PDV"
        description="Vendas do balcão entram no mesmo núcleo de pedidos e no mesmo catálogo do salão e do delivery."
      />
      {serviceCalls.length > 0 && (
        <section className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-sm" role="status" aria-live="polite">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            <h2 className="text-sm font-semibold">Solicitações de atendimento</h2>
            <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-semibold">{serviceCalls.length}</span>
          </div>
          <div className="mt-3 space-y-2">
            {serviceCalls.map((call) => (
              <div key={call.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white/80 px-3 py-2">
                <div>
                  <p className="text-sm font-semibold">Mesa {call.table_label || "—"} solicitou atendimento</p>
                  <p className="text-xs text-amber-800">{callLabel[call.type] || "Chamada da equipe"}</p>
                </div>
                <button type="button" onClick={() => dismissCall(call)} className="inline-flex items-center gap-1 rounded-full border border-amber-300 px-3 py-1.5 text-xs font-medium hover:bg-amber-100">
                  <Check className="h-3.5 w-3.5" /> Atendido
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Buscar produto…"
              className="h-9 flex-1 rounded-full border border-border bg-card px-4 text-[12.5px] outline-none focus:border-foreground/30"
            />
            <button
              onClick={() => setCategoryId("all")}
              className={`rounded-full border px-3 py-1.5 text-[12px] ${
                categoryId === "all" ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground"
              }`}
            >
              Tudo
            </button>
            {(data?.categories || []).map((category) => (
              <button
                key={category.id}
                onClick={() => setCategoryId(category.id)}
                className={`rounded-full border px-3 py-1.5 text-[12px] ${
                  categoryId === category.id
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground"
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>

          {products.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border px-6 py-16 text-center text-[13px] text-muted-foreground">
              Nenhum produto disponível. Cadastre o cardápio em Produtos.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <button
                  key={product.id}
                  onClick={() => setSelectedProduct(product)}
                  className="flex flex-col rounded-xl border border-border bg-card p-3 text-left transition-transform hover:-translate-y-0.5"
                >
                  <span className="line-clamp-2 text-[12.5px] font-medium leading-tight">{product.name}</span>
                  <span className="num mt-auto pt-2 text-[12px] text-primary">{brl(product.price_cents)}</span>
                  {product.track_stock && (
                    <span className="text-[10px] text-muted-foreground">estoque {product.stock_quantity ?? 0}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <CartPanel cart={cart}>
          <div className="space-y-2.5">
            <select
              value={tableId}
              onChange={(event) => setTableId(event.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[12.5px]"
            >
              <option value="">Balcão / retirada</option>
              {(data?.tables || []).map((table) => (
                <option key={table.id} value={table.id}>
                  Mesa {table.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <input
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
                placeholder="desconto R$"
                className="h-9 w-28 rounded-lg border border-border bg-background px-2.5 text-[12px]"
              />
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                className="h-9 flex-1 rounded-lg border border-border bg-background px-2.5 text-[12px]"
              >
                {Object.entries(methodLabel).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {discountCents > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Subtotal {brl(cart.subtotal)} · desconto {brl(discountCents)} · total {brl(total)}
              </p>
            )}

            <button
              onClick={finish}
              disabled={saving || cart.lines.length === 0}
              className="w-full rounded-full bg-primary py-2.5 text-[13px] font-medium text-primary-foreground disabled:opacity-50"
            >
              {saving ? "Registrando…" : `Finalizar venda · ${brl(total)}`}
            </button>
            <p className="text-[10.5px] leading-relaxed text-muted-foreground">
              O valor é recalculado no servidor a partir do catálogo. Pagamento em dinheiro exige caixa aberto.
            </p>
            {cart.lines.length > 0 && (
              <p className="text-[10.5px] text-muted-foreground">
                Desconto de referência: {centsToInput(discountCents)}
              </p>
            )}
          </div>
        </CartPanel>
      </div>

      <ProductOptionsDialog
        product={selectedProduct}
        groups={data?.groups || []}
        onClose={() => setSelectedProduct(null)}
        onAdd={(product, options) => cart.add(product, options)}
      />
    </div>
  );
}