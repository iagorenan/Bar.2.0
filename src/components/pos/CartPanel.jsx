import { brl } from "@/lib/format";

export default function CartPanel({ cart, children }) {
  return (
    <aside className="flex h-fit flex-col rounded-xl border border-border bg-card lg:sticky lg:top-4">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-[13px] font-medium">Comanda</h2>
        {cart.lines.length > 0 && (
          <button onClick={cart.clear} className="text-[11px] text-muted-foreground hover:text-destructive">
            limpar
          </button>
        )}
      </header>

      {cart.lines.length === 0 ? (
        <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">
          Toque nos produtos para montar a venda.
        </p>
      ) : (
        <ul className="max-h-[38vh] divide-y divide-border/60 overflow-y-auto px-4">
          {cart.lines.map((line) => (
            <li key={line.key} className="py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium leading-tight">{line.name}</p>
                  {line.addons?.length > 0 && (
                    <p className="text-[10.5px] text-muted-foreground">
                      + {line.addons.map((a) => a.name).join(", ")}
                    </p>
                  )}
                  {line.notes && <p className="text-[10.5px] italic text-muted-foreground">“{line.notes}”</p>}
                </div>
                <span className="num shrink-0 text-[12px] text-muted-foreground">
                  {brl((line.unit_price_cents + line.addons.reduce((s, a) => s + a.price_cents, 0)) * line.quantity)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  onClick={() => cart.setQuantity(line.key, line.quantity - 1)}
                  className="h-6 w-6 rounded-full border border-border text-xs"
                >
                  −
                </button>
                <span className="num text-[12px]">{line.quantity}</span>
                <button
                  onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
                  className="h-6 w-6 rounded-full border border-border text-xs"
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Total</span>
          <span className="num font-display text-xl">{brl(cart.subtotal)}</span>
        </div>
      </div>
      <div className="px-4 pb-4">{children}</div>
    </aside>
  );
}