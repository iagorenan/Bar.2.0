import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { brl } from "@/lib/format";

const sectorNames = {
  kitchen: "Cozinha",
  bar: "Bar",
  counter: "Balcão",
  other: "Outros",
};

function Field({ label, value }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-[13px] font-medium">{value || "—"}</p>
    </div>
  );
}

export default function ProductTechnicalSheet({
  open,
  product,
  categories = [],
  suppliers = [],
  onClose,
}) {
  if (!product) return null;

  const category = categories.find((c) => c.id === product.category_id);
  const supplier = suppliers.find((s) => s.id === product.supplier_id);
  const price = Number(product.price_cents || 0);
  const cost = Number(product.cost_cents || 0);
  const margin = price > 0 ? ((price - cost) / price) * 100 : 0;

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogTitle className="font-display text-xl">Ficha técnica</DialogTitle>

        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-4">
            <h3 className="font-semibold text-base">{product.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{product.description || "Sem descrição."}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" value={category?.name} />
            <Field label="Setor de produção" value={sectorNames[product.production_sector] || product.production_sector} />
            <Field label="Preço de venda" value={brl(price)} />
            <Field label="Custo" value={brl(cost)} />
            <Field label="Margem de contribuição" value={`${margin.toFixed(1)}%`} />
            <Field label="Tempo de preparo" value={`${product.prep_minutes || 0} min`} />
            <Field label="Fornecedor" value={supplier?.name} />
            <Field label="Unidade" value={product.unit_measure || "un."} />
          </div>

          <div className="rounded-lg border border-border p-4">
            <h4 className="mb-3 text-sm font-medium">Composição</h4>
            {Array.isArray(product.technical_sheet) && product.technical_sheet.length > 0 ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase text-muted-foreground">
                    <th className="pb-2">Ingrediente</th>
                    <th className="pb-2 text-right">Quantidade</th>
                  </tr>
                </thead>
                <tbody>
                  {product.technical_sheet.map((item, idx) => (
                    <tr key={idx} className="border-b border-border/50 last:border-0">
                      <td className="py-1.5">{item.name}</td>
                      <td className="py-1.5 text-right num">
                        {item.quantity} {item.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-[12.5px] text-muted-foreground">Sem composição cadastrada.</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant={product.available === false ? "secondary" : "success"}>
              {product.available === false ? "Pausado" : "Disponível"}
            </Badge>
            {product.track_stock && (
              <Badge variant={Number(product.stock_quantity || 0) <= 0 ? "destructive" : "default"}>
                Saldo: {product.stock_quantity || 0} {product.unit_measure || "un."}
              </Badge>
            )}
            {product.delivery_enabled && <Badge variant="outline">Delivery</Badge>}
            {product.qr_menu_enabled && <Badge variant="outline">QR Menu</Badge>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}