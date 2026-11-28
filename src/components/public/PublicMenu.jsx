import { useMemo, useState } from "react";
import { brl } from "@/lib/format";

export default function PublicMenu({ categories, products, onSelect, accent }) {
  const [activeCategory, setActiveCategory] = useState("all");

  const grouped = useMemo(() => {
    const list = activeCategory === "all" ? products : products.filter((p) => p.category_id === activeCategory);
    return list;
  }, [products, activeCategory]);

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-4 mb-4 flex gap-2 overflow-x-auto border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur">
        <button
          onClick={() => setActiveCategory("all")}
          className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12px] ${
            activeCategory === "all" ? "border-transparent text-white" : "border-border text-muted-foreground"
          }`}
          style={activeCategory === "all" ? { backgroundColor: accent } : undefined}
        >
          Tudo
        </button>
        {categories.map((category) => (
          <button
            key={category.id}
            onClick={() => setActiveCategory(category.id)}
            className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12px] ${
              activeCategory === category.id ? "border-transparent text-white" : "border-border text-muted-foreground"
            }`}
            style={activeCategory === category.id ? { backgroundColor: accent } : undefined}
          >
            {category.name}
          </button>
        ))}
      </div>

      {grouped.length === 0 ? (
        <p className="py-16 text-center text-[13px] text-muted-foreground">Nenhum item disponível agora.</p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {grouped.map((product) => (
            <button
              key={product.id}
              onClick={() => onSelect(product)}
              className="flex min-h-[122px] items-stretch gap-3 rounded-2xl border border-border bg-card p-3 text-left transition-transform hover:-translate-y-0.5"
            >
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-[98px] w-[98px] shrink-0 rounded-xl object-cover object-center"
                  loading="lazy"
                />
              ) : (
                <span
                  className="grid h-[98px] w-[98px] shrink-0 place-items-center rounded-xl text-lg font-display text-white"
                  style={{ backgroundColor: accent }}
                >
                  {product.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium leading-tight">{product.name}</p>
                {product.description && (
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{product.description}</p>
                )}
                <p className="num mt-1 text-[13px]" style={{ color: accent }}>
                  {brl(product.price_cents)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}