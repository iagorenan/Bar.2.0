import { useMemo, useState } from "react";
import { ExternalLink, Image as ImageIcon, Plus, Search, X } from "lucide-react";
import { brl } from "@/lib/format";
import { isGooglePhotosShareUrl } from "@/lib/image-url";

const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

export default function PublicMenu({ categories, products, onSelect, accent }) {
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");

  const visibleProducts = useMemo(() => {
    const term = normalize(search.trim());
    return products.filter((product) => {
      const inCategory = activeCategory === "all" || product.category_id === activeCategory;
      const matchesSearch = !term || normalize(`${product.name} ${product.description}`).includes(term);
      return inCategory && matchesSearch;
    });
  }, [products, activeCategory, search]);

  const countByCategory = (categoryId) => products.filter((product) => categoryId === "all" || product.category_id === categoryId).length;

  return (
    <section aria-label="Cardápio" className="min-w-0">
      <div className="mb-3 flex items-end justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Cardápio</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">Escolha seus itens</h2>
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-medium text-muted-foreground" aria-live="polite">
          {visibleProducts.length} {visibleProducts.length === 1 ? "item" : "itens"}
        </span>
      </div>

      <div className="sticky top-0 z-20 -mx-4 mb-4 space-y-2 border-y border-border/70 bg-background/95 px-4 py-3 backdrop-blur-xl sm:rounded-b-xl sm:border-x">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar no cardápio"
            aria-label="Buscar produtos no cardápio"
            className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-10 text-sm outline-none transition-colors placeholder:text-muted-foreground/80 focus:border-primary/50 focus:ring-2 focus:ring-primary/10"
          />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" /></button>}
        </label>

        <nav aria-label="Categorias do cardápio" className="-mx-1 flex gap-2 overflow-x-auto overscroll-x-contain px-1 pb-0.5 [scrollbar-width:thin]">
          {[{ id: "all", name: "Tudo" }, ...categories].map((category) => {
            const active = activeCategory === category.id;
            const count = countByCategory(category.id);
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setActiveCategory(category.id)}
                aria-pressed={active}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-transparent text-white shadow-sm" : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"}`}
                style={active ? { backgroundColor: accent } : undefined}
              >
                <span>{category.name}</span>
                <span className={`text-[10px] tabular-nums ${active ? "text-white/75" : "text-muted-foreground/70"}`}>{count}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-12 text-center">
          <p className="text-sm font-medium">{search ? "Não encontramos esse item." : "Nenhum item disponível nesta categoria."}</p>
          <p className="mt-1 text-xs text-muted-foreground">{search ? "Confira a escrita ou tente outro nome." : "Volte mais tarde para conferir as opções."}</p>
          {search && <button type="button" onClick={() => setSearch("")} className="mt-3 text-xs font-semibold text-primary hover:underline">Limpar busca</button>}
        </div>
      ) : (
        <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 sm:gap-3">
          {visibleProducts.map((product) => {
            const googlePhotoLink = isGooglePhotosShareUrl(product.image_url);
            return (
              <article key={product.id} className="group flex min-w-0 items-center gap-2 rounded-2xl border border-border/80 bg-card p-2.5 shadow-sm transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md sm:gap-3 sm:p-3">
                <button type="button" onClick={() => onSelect(product)} aria-label={`Personalizar ${product.name}, ${brl(product.price_cents)}`} className="flex min-h-[84px] min-w-0 flex-1 items-stretch gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-24 sm:gap-3">
                  {product.image_url && !googlePhotoLink ? (
                    <img src={product.image_url} alt={product.name} className="h-20 w-20 shrink-0 rounded-xl bg-muted object-cover object-center sm:h-24 sm:w-24" loading="lazy" />
                  ) : googlePhotoLink ? (
                    <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-secondary text-[9px] text-muted-foreground sm:h-24 sm:w-24 sm:text-[10px]"><span className="flex flex-col items-center gap-1"><ImageIcon className="h-4 w-4 sm:h-5 sm:w-5" />Google Fotos</span></span>
                  ) : (
                    <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl text-xl font-semibold text-white sm:h-24 sm:w-24" style={{ backgroundColor: accent }}>{product.name.slice(0, 1)}</span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col py-0.5">
                    <span className="line-clamp-2 break-words text-[13px] font-semibold leading-snug sm:text-sm">{product.name}</span>
                    {product.description && <span className="mt-1 line-clamp-2 break-words text-[10.5px] leading-snug text-muted-foreground sm:text-[11px]">{product.description}</span>}
                    <span className="num mt-auto pt-1.5 text-[13px] font-semibold" style={{ color: accent }}>{brl(product.price_cents)}</span>
                  </span>
                  {!googlePhotoLink && <span className="grid h-7 w-7 shrink-0 place-items-center self-end rounded-full text-white transition-transform group-hover:scale-105" style={{ backgroundColor: accent }} aria-hidden="true"><Plus className="h-4 w-4" /></span>}
                </button>
                {googlePhotoLink && <a href={product.image_url} target="_blank" rel="noreferrer" aria-label={`Abrir foto de ${product.name} no Google Fotos`} title="Abrir foto compartilhada" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-primary hover:bg-primary/10"><ExternalLink className="h-4 w-4" /></a>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
