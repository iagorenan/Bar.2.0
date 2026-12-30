import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import ThemeMenu from "@/components/common/ThemeMenu";

const links = [
  { label: "Produto", href: "#produto" },
  { label: "Recursos", href: "#recursos" },
  { label: "Segmentos", href: "#segmentos" },
  { label: "Planos", href: "#planos" },
  { label: "Perguntas", href: "#perguntas" },
];

export function Brand({ tone = "ink" }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-primary text-primary-foreground font-display text-base leading-none">
        M
      </span>
      <span className={`font-display text-lg tracking-tight ${tone === "light" ? "text-primary-foreground" : "text-foreground"}`}>
        Mesa<span className="text-primary">OS</span>
      </span>
    </Link>
  );
}

export default function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled ? "border-b border-border bg-background/95 shadow-sm backdrop-blur-xl" : "border-b border-border/50 bg-background/80 backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
        <Brand />
        <nav className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <ThemeMenu />
          <Link
            to="/login"
            className="rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md"
          >
            Ir para o sistema
          </Link>
          <Link
            to="/register"
            className="rounded-full border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-primary/35 hover:bg-card"
          >
            Criar conta
          </Link>
        </div>
        <div className="md:hidden">
          <ThemeMenu />
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="grid h-9 w-9 place-items-center rounded-full border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Fechar menu" : "Abrir menu"}
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>
      {open && (
        <div id="mobile-menu" className="border-t border-border bg-background/98 px-5 py-4 shadow-lg shadow-foreground/5 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-4">
            {links.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="text-sm text-muted-foreground">
                {l.label}
              </a>
            ))}
            <div className="flex flex-col gap-2 pt-2">
              <Link to="/login" className="rounded-full bg-primary px-4 py-3 text-center text-sm font-semibold text-primary-foreground">
                Ir para o sistema
              </Link>
              <Link to="/register" className="rounded-full border border-border px-4 py-2 text-center text-sm">
                Criar conta
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
