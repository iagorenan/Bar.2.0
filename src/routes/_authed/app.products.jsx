import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl, sectorLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import ProductDialog from "@/components/products/ProductDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/products")({
  component: ProductsPage,
  head: () => ({ meta: [{ title: "Produtos · MesaOS" }] }),
});

function ProductsPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const organizationId = establishment?.organization_id;
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [term, setTerm] = useState("");

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["catalog", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const [products, categories, groups] = await Promise.all([
        mesaApi.entities.Product.filter({ establishment_id: establishmentId }, { sort: "name" }),
        mesaApi.entities.Category.filter({ establishment_id: establishmentId }, { sort: "sort_order" }),
        mesaApi.entities.AddonGroup.filter({ establishment_id: establishmentId }, { sort: "name" }),
      ]);
      return { products: products.items, categories: categories.items, groups: groups.items };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["catalog"] });

  const toggleAvailable = useMutation({
    mutationFn: ({ id, available }) => mesaApi.entities.Product.update(id, { available }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id) => mesaApi.entities.Product.delete(id),
    onSuccess: () => {
      toast.success("Produto removido.");
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível remover."),
  });

  const categoryName = (id) => (data?.categories || []).find((c) => c.id === id)?.name || "sem categoria";

  const products = useMemo(() => {
    const list = data?.products || [];
    const needle = term.trim().toLowerCase();
    return needle ? list.filter((p) => p.name.toLowerCase().includes(needle)) : list;
  }, [data, term]);

  return (
    <div>
      <PageHeader
        eyebrow="Catálogo único"
        title="Produtos"
        description="Um único cadastro para salão, QR Menu, delivery e PDV. O estoque é compartilhado entre todos os canais."
        action={
          <Button
            className="rounded-full"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Novo produto
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Buscar no cardápio…"
          className="h-9 w-full max-w-xs rounded-full border border-border bg-card px-4 text-[12.5px] outline-none focus:border-foreground/30"
        />
        <span className="text-[11.5px] text-muted-foreground">{products.length} itens</span>
      </div>

      {isError ? (
        <ErrorState title="Não foi possível carregar o catálogo de produtos." message={error?.message} onRetry={refetch} />
      ) : isPending ? (
        <LoadingState label="Carregando produtos, categorias e adicionais…" />
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50"><EmptyState title={term ? "Nenhum produto corresponde à busca." : "Seu catálogo ainda está vazio."} description={term ? "Tente outro termo." : "Cadastre o primeiro produto para começar a vender."} action={<Button onClick={() => { setEditing(null); setDialogOpen(true); }}>Cadastrar primeiro produto</Button>} /></div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-normal">Produto</th>
                  <th className="px-4 py-2.5 font-normal">Categoria</th>
                  <th className="px-4 py-2.5 font-normal">Setor</th>
                  <th className="px-4 py-2.5 font-normal">Canais</th>
                  <th className="px-4 py-2.5 font-normal">Estoque</th>
                  <th className="px-4 py-2.5 text-right font-normal">Preço</th>
                  <th className="px-4 py-2.5 text-right font-normal"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {products.map((product) => (
                  <tr key={product.id} className="text-[12.5px]">
                    <td className="px-4 py-2.5">
                      <p className={`font-medium ${product.available === false ? "text-muted-foreground line-through" : ""}`}>
                        {product.name}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground">{product.description}</p>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{categoryName(product.category_id)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{sectorLabel[product.production_sector] || "—"}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1">
                        {product.delivery_enabled !== false && (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px]">delivery</span>
                        )}
                        {product.qr_menu_enabled !== false && (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px]">QR</span>
                        )}
                      </div>
                    </td>
                    <td className="num px-4 py-2.5 text-muted-foreground">
                      {product.track_stock ? product.stock_quantity ?? 0 : "livre"}
                    </td>
                    <td className="num px-4 py-2.5 text-right">{brl(product.price_cents)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => toggleAvailable.mutate({ id: product.id, available: product.available === false })}
                          className="rounded-full border border-border px-2 py-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                        >
                          {product.available === false ? "ativar" : "pausar"}
                        </button>
                        <button
                          onClick={() => {
                            setEditing(product);
                            setDialogOpen(true);
                          }}
                          className="grid h-7 w-7 place-items-center rounded-full border border-border"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Excluir ${product.name}?`)) remove.mutate(product.id);
                          }}
                          className="px-1 text-[10.5px] text-muted-foreground hover:text-destructive"
                        >
                          excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ProductDialog
        open={dialogOpen}
        product={editing}
        categories={data?.categories || []}
        groups={data?.groups || []}
        organizationId={organizationId}
        establishmentId={establishmentId}
        onClose={() => setDialogOpen(false)}
        onSaved={refresh}
      />
    </div>
  );
}
