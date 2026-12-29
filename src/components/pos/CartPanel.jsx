import { brl } from "@/lib/format";

export default function CartPanel({ cart, children }) {
  const itemCount = cart.lines.reduce((count, line) => count + line.quantity, 0);
  return (
    <aside className="flex h-fit min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-md xl:sticky xl:top-4">
      <header className="flex items-center justify-between border-b border-border bg-muted/50 px-4 py-3.5">
        <div>
          <h2 className="text-sm font-semibold">Comanda</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{itemCount} {itemCount === 1 ? "item" : "itens"}</p>
        </div>
        {cart.lines.length > 0 && (
          <button onClick={cart.clear} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
            limpar
          </button>
        )}
      </header>

      {cart.lines.length === 0 ? (
        <div className="grid min-h-40 place-items-center px-5 text-center">
          <div>
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
              <span className="text-xl">＋</span>
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">Sua comanda começa aqui</p>
            <p className="mt-1 text-xs text-muted-foreground">Escolha um produto no cardápio.</p>
          </div>
        </div>
      ) : (
        <ul className="max-h-[42vh] divide-y divide-border/60 overflow-y-auto px-4">
          {cart.lines.map((line) => (
            <li key={line.key} className="py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug">{line.name}</p>
                  {line.addons?.length > 0 && (
                    <p className="text-[10.5px] text-muted-foreground">
                      + {line.addons.map((a) => a.name).join(", ")}
                    </p>
                  )}
                  {line.notes && <p className="text-[10.5px] italic text-muted-foreground">“{line.notes}”</p>}
                </div>
                <span className="num shrink-0 text-xs font-medium text-foreground">
                  {brl((line.unit_price_cents + line.addons.reduce((s, a) => s + a.price_cents, 0)) * line.quantity)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  onClick={() => cart.setQuantity(line.key, line.quantity - 1)}
                  aria-label={`Remover uma unidade de ${line.name}`}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-border text-base hover:bg-muted"
                >
                  −
                </button>
                <span className="num min-w-5 text-center text-sm font-medium">{line.quantity}</span>
                <button
                  onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
                  aria-label={`Adicionar uma unidade de ${line.name}`}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-border text-base hover:bg-muted"
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-border bg-muted/30 px-4 py-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">Total da comanda</span>
          <span className="num font-display text-2xl font-semibold tracking-tight">{brl(cart.subtotal)}</span>
        </div>
      </div>
      <div className="px-4 pb-4">{children}</div>
    </aside>
  );
}
