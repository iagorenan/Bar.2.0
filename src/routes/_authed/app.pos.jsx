import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Check, Search, Utensils } from "lucide-react";
import { toast } from "sonner";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { useCart } from "@/lib/useCart";
import { createStaffOrder, registerPayment } from "@/lib/server/workspace";
import { brl, callLabel, centsToInput, methodLabel, toCents } from "@/lib/format";
import { printReceipt } from "@/lib/print-receipt";
import { isGooglePhotosShareUrl } from "@/lib/image-url";
import PageHeader from "@/components/common/PageHeader";
import CartPanel from "@/components/pos/CartPanel";
import ProductOptionsDialog from "@/components/pos/ProductOptionsDialog";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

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

  const { data, isPending: catalogPending, isError: catalogError, error: catalogErrorDetail, refetch: refetchCatalog } = useQuery({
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
        description="Busque no cardápio, monte a comanda e finalize a venda em um só lugar."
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
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <div className="rounded-2xl border border-border/80 bg-card p-3 shadow-sm sm:p-4">
            <label className="flex h-11 items-center gap-2.5 rounded-xl border border-input bg-background px-3.5 text-muted-foreground focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Buscar produto no cardápio…"
                aria-label="Buscar produto no cardápio"
                className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <span className="hidden text-xs sm:inline">{products.length} itens</span>
            </label>
            <nav aria-label="Categorias do cardápio" className="sidebar-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
              {[{ id: "all", name: "Todos" }, ...(data?.categories || [])].map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryId(category.id)}
                  aria-pressed={categoryId === category.id}
                  className={`min-h-9 shrink-0 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    categoryId === category.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </nav>
          </div>

          {catalogError ? (
            <div className="mt-4"><ErrorState title="Não foi possível carregar o catálogo do PDV." message={catalogErrorDetail?.message} onRetry={refetchCatalog} /></div>
          ) : catalogPending ? (
            <div className="mt-4"><LoadingState label="Carregando produtos e mesas…" /></div>
          ) : products.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border px-6 py-16 text-center text-[13px] text-muted-foreground">
              Nenhum produto disponível. Cadastre o cardápio em Produtos.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
              {products.map((product) => (
                <button
                  key={product.id}
                  onClick={() => setSelectedProduct(product)}
                  aria-label={`Adicionar ${product.name}, ${brl(product.price_cents)}`}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card text-left shadow-sm transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="relative block aspect-[4/3] w-full overflow-hidden bg-muted">
                    {product.image_url && !isGooglePhotosShareUrl(product.image_url) ? (
                      <img src={product.image_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    ) : (
                      <span className="grid h-full w-full place-items-center bg-gradient-to-br from-secondary to-muted text-primary/70">
                        <Utensils className="h-7 w-7" aria-hidden="true" />
                      </span>
                    )}
                    {product.track_stock && Number(product.stock_quantity ?? 0) <= 5 && (
                      <span className="absolute left-2 top-2 rounded-md bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-950 shadow-sm">
                        Estoque baixo
                      </span>
                    )}
                    <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-background text-primary shadow-md transition-colors group-hover:bg-primary group-hover:text-primary-foreground" aria-hidden="true">
                      <span className="text-xl leading-none">+</span>
                    </span>
                  </span>
                  <span className="flex min-h-[82px] flex-1 flex-col p-3">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{product.name}</span>
                    {product.description && <span className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">{product.description}</span>}
                    <span className="num mt-auto pt-2.5 text-sm font-semibold text-primary">{brl(product.price_cents)}</span>
                  </span>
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
