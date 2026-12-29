import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Filter, ArrowUpRight, ArrowDownRight, AlertTriangle } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import StockMovementDialog from "@/components/stock/StockMovementDialog";
import ProductTechnicalSheet from "@/components/stock/ProductTechnicalSheet";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/stock")({
  component: StockPage,
  head: () => ({ meta: [{ title: "Estoque · MesaOS" }] }),
});

function StockPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const [term, setTerm] = useState("");
  const [stockFilter, setStockFilter] = useState("all"); // all, low, out
  const [movementDialogOpen, setMovementDialogOpen] = useState(false);
  const [movementProduct, setMovementProduct] = useState(null);
  const [sheetDialogOpen, setSheetDialogOpen] = useState(false);
  const [sheetProduct, setSheetProduct] = useState(null);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["catalog", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const [products, categories, suppliers] = await Promise.all([
        mesaApi.entities.Product.filter({ establishment_id: establishmentId }, { sort: "name" }),
        mesaApi.entities.Category.filter({ establishment_id: establishmentId }, { sort: "sort_order" }),
        mesaApi.entities.Supplier.filter({ establishment_id: establishmentId }, { sort: "name" }).catch(() => ({ items: [] })),
      ]);
      return { products: products.items, categories: categories.items, suppliers: suppliers.items };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["catalog"] });

  const adjustStock = useMutation({
    mutationFn: ({ productId, quantity, direction }) =>
      mesaApi.stock.adjust({ productId, quantity, direction }),
    onSuccess: () => {
      toast.success("Estoque ajustado com sucesso.");
      refresh();
    },
    onError: (error) => toast.error(error?.message || "Não foi possível ajustar o estoque."),
  });

  const openMovementDialog = (product, direction = "in") => {
    setMovementProduct(product);
    setMovementDialogOpen(true);
  };

  const openSheetDialog = (product) => {
    setSheetProduct(product);
    setSheetDialogOpen(true);
  };

  const filteredProducts = data?.products
    ?.filter((p) => {
      if (term && !p.name.toLowerCase().includes(term.toLowerCase())) return false;
      if (stockFilter === "low" && p.track_stock && (p.stock_quantity || 0) <= (p.min_stock || 0)) return true;
      if (stockFilter === "out" && p.track_stock && (p.stock_quantity || 0) <= 0) return true;
      if (stockFilter === "all") return true;
      return false;
    })
    ?.sort((a, b) => (a.track_stock && (a.stock_quantity || 0) <= (a.min_stock || 0) ? -1 : 1)) ?? [];

  const lowStockCount = data?.products?.filter((p) => p.track_stock && (p.stock_quantity || 0) <= (p.min_stock || 0)).length ?? 0;
  const outOfStockCount = data?.products?.filter((p) => p.track_stock && (p.stock_quantity || 0) <= 0).length ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Inventário"
        title="Estoque"
        description="Controle de entradas, saídas, estoque mínimo e ficha técnica."
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => openMovementDialog(data?.products?.[0], "in")} disabled={!data?.products?.length}>
              <Plus className="mr-2 h-4 w-4" />
              Nova movimentação
            </Button>
          </div>
        }
      />

      {isError ? <ErrorState title="Não foi possível carregar o estoque." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando produtos, categorias e fornecedores…" /> : <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              placeholder="Buscar por nome..."
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="max-w-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-sm text-muted-foreground">Filtro</Label>
            <Select value={stockFilter} onValueChange={setStockFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="low">Baixo estoque</SelectItem>
                <SelectItem value="out">Sem estoque</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge variant={lowStockCount > 0 ? "destructive" : "default"} className="gap-1">
            <AlertTriangle className="h-3 w-3" />
            Estoque baixo: {lowStockCount}
          </Badge>
          <Badge variant={outOfStockCount > 0 ? "destructive" : "default"} className="gap-1">
            <ArrowDownRight className="h-3 w-3" />
            Sem estoque: {outOfStockCount}
          </Badge>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
          <Table className="min-w-[740px]">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[40%]">Produto</TableHead>
                <TableHead className="w-[15%]">Categoria</TableHead>
                <TableHead className="w-[10%] text-right">Saldo</TableHead>
                <TableHead className="w-[10%] text-right">Mínimo</TableHead>
                <TableHead className="w-[10%] text-center">Status</TableHead>
                <TableHead className="w-[15%] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    Nenhum produto encontrado.
                  </TableCell>
                </TableRow>
              ) : (
                filteredProducts.map((product) => {
                  const stock = Number(product.stock_quantity || 0);
                  const minStock = Number(product.min_stock || 0);
                  const isLow = product.track_stock && stock <= minStock && stock > 0;
                  const isOut = product.track_stock && stock <= 0;
                  const category = data?.categories?.find((c) => c.id === product.category_id);

                  return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell className="text-muted-foreground">{category?.name || "—"}</TableCell>
                      <TableCell className="text-right num font-mono">{product.track_stock ? stock : "—"}</TableCell>
                      <TableCell className="text-right num font-mono">{product.track_stock ? minStock : "—"}</TableCell>
                      <TableCell className="text-center">
                        {product.track_stock ? (
                          isOut ? (
                            <Badge variant="destructive">Sem estoque</Badge>
                          ) : isLow ? (
                            <Badge variant="destructive">Baixo</Badge>
                          ) : (
                            <Badge variant="success">OK</Badge>
                          )
                        ) : (
                          <Badge variant="secondary">Não rastreado</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openSheetDialog(product)}
                            title="Ficha técnica"
                          >
                            <ArrowUpRight className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openMovementDialog(product, "in")}
                            title="Entrada"
                          >
                            <ArrowUpRight className="h-4 w-4 text-green-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openMovementDialog(product, "out")}
                            disabled={stock <= 0}
                            title="Saída"
                          >
                            <ArrowDownRight className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
          </div>
        </div>
      </div>}

      <StockMovementDialog
        open={movementDialogOpen}
        product={movementProduct}
        onClose={() => setMovementDialogOpen(false)}
        onSaved={refresh}
      />

      <ProductTechnicalSheet
        open={sheetDialogOpen}
        product={sheetProduct}
        categories={data?.categories || []}
        suppliers={data?.suppliers || []}
        onClose={() => setSheetDialogOpen(false)}
      />
    </div>
  );
}
