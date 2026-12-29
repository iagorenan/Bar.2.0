import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl, sectorLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StockAdjustDialog from "@/components/products/StockAdjustDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/inventory")({
  component: InventoryPage,
  head: () => ({ meta: [{ title: "Inventário · MesaOS" }] }),
});

function InventoryPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [term, setTerm] = useState("");
  const [dialog, setDialog] = useState(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["inventory", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const [products, categories] = await Promise.all([
        mesaApi.entities.Product.filter({ establishment_id: establishmentId }, { sort: "name", limit: 300 }),
        mesaApi.entities.Category.filter({ establishment_id: establishmentId }, { sort: "sort_order" }),
      ]);
      return { products: products.items, categories: categories.items };
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["inventory"] });
    queryClient.invalidateQueries({ queryKey: ["catalog"] });
  };

  const enableTracking = async (product) => {
    try {
      await mesaApi.entities.Product.update(product.id, { track_stock: true });
      await refresh();
      toast.success("Controle de estoque ativado.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível ativar o controle de estoque.");
    }
  };

  const products = useMemo(() => {
    const list = data?.products || [];
    const needle = term.trim().toLowerCase();
    return needle ? list.filter((p) => p.name.toLowerCase().includes(needle)) : list;
  }, [data, term]);

  const tracked = products.filter((product) => product.track_stock);
  const units = tracked.reduce((sum, product) => sum + Number(product.stock_quantity || 0), 0);
  const zeroed = tracked.filter((product) => Number(product.stock_quantity || 0) <= 0).length;
  const value = tracked.reduce(
    (sum, product) => sum + Number(product.cost_cents || 0) * Number(product.stock_quantity || 0),
    0,
  );

  const categoryName = (id) => (data?.categories || []).find((c) => c.id === id)?.name || "sem categoria";

  return (
    <div>
      <PageHeader
        eyebrow="Catálogo único"
        title="Inventário"
        description="Saldo compartilhado entre salão, PDV, QR Menu e delivery. Entradas e saídas manuais são auditadas e nunca deixam o saldo negativo."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          ["Itens controlados", `${tracked.length}`],
          ["Unidades em estoque", `${units}`],
          ["Custo do estoque", brl(value)],
        ].map(([label, result]) => (
          <div key={label} className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
            <p className="num mt-1 font-display text-xl">{result}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Buscar produto…"
          className="h-9 w-full max-w-xs rounded-full border border-border bg-card px-4 text-[12.5px] outline-none focus:border-foreground/30"
        />
        <span className="text-[11.5px] text-muted-foreground">
          {products.length} itens · {zeroed} sem saldo
        </span>
      </div>

      {isError ? (
        <ErrorState title="Não foi possível carregar o inventário." message={error?.message} onRetry={refetch} />
      ) : isLoading ? (
        <LoadingState label="Carregando inventário…" />
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50"><EmptyState title="Nenhum produto cadastrado." description="Crie produtos no catálogo para acompanhar o estoque." /></div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-normal">Produto</th>
                  <th className="px-4 py-2.5 font-normal">Categoria</th>
                  <th className="px-4 py-2.5 font-normal">Setor</th>
                  <th className="px-4 py-2.5 text-right font-normal">Saldo</th>
                  <th className="px-4 py-2.5 text-right font-normal">Custo</th>
                  <th className="px-4 py-2.5 text-right font-normal">Ajuste</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {products.map((product) => {
                  const trackedRow = Boolean(product.track_stock);
                  const stock = Number(product.stock_quantity || 0);
                  return (
                    <tr key={product.id} className="text-[12.5px]">
                      <td className="px-4 py-2.5">
                        <p className="font-medium">{product.name}</p>
                        {product.available === false && (
                          <p className="text-[10.5px] text-muted-foreground">pausado no cardápio</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">{categoryName(product.category_id)}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{sectorLabel[product.production_sector] || "—"}</td>
                      <td className="px-4 py-2.5 text-right">
                        {trackedRow ? (
                          <span className={`num ${stock <= 0 ? "text-destructive" : ""}`}>{stock} un.</span>
                        ) : (
                          <span className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">livre</span>
                        )}
                      </td>
                      <td className="num px-4 py-2.5 text-right text-muted-foreground">
                        {trackedRow ? brl(Number(product.cost_cents || 0) * stock) : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {trackedRow ? (
                            <>
                              <button
                                onClick={() => setDialog({ product, direction: "in" })}
                                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10.5px] hover:bg-secondary"
                              >
                                <Plus className="h-3 w-3" /> entrada
                              </button>
                              <button
                                onClick={() => setDialog({ product, direction: "out" })}
                                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10.5px] hover:bg-secondary"
                              >
                                <Minus className="h-3 w-3" /> saída
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => enableTracking(product)}
                              className="rounded-full border border-border px-2.5 py-1 text-[10.5px] text-muted-foreground hover:text-foreground"
                            >
                              controlar estoque
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <StockAdjustDialog
        open={Boolean(dialog)}
        product={dialog?.product}
        direction={dialog?.direction}
        onClose={() => setDialog(null)}
        onSaved={refresh}
      />
    </div>
  );
}
