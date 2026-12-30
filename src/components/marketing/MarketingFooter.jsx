import { Link } from "@tanstack/react-router";
import { Brand } from "./MarketingNav";

export default function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-foreground text-background">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Brand tone="light" />
          <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-background/60">
            Plataforma de gestão para restaurantes, bares e lanchonetes. Uma única operação, vários canais de venda.
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-background/60">Produto</p>
          <div className="mt-3 flex flex-col gap-2 text-[13px] text-background/75">
            <a href="#recursos" className="hover:text-background">Recursos</a>
            <a href="#canais" className="hover:text-background">Canais</a>
            <a href="#segmentos" className="hover:text-background">Segmentos</a>
            <a href="#planos" className="hover:text-background">Planos</a>
            <a href="#perguntas" className="hover:text-background">Perguntas</a>
          </div>
        </div>
        <div>
          <p className="text-xs font-medium text-background/60">Acesso</p>
          <div className="mt-3 flex flex-col gap-2 text-[13px] text-background/75">
            <Link to="/login" className="hover:text-background">Entrar no sistema</Link>
            <Link to="/register" className="hover:text-background">Criar conta</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-background/10 px-5 py-5">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px] text-background/45">
          <span>© {2026} MesaOS. Todos os direitos reservados.</span>
          <span>Feito para a operação real do Brasil.</span>
        </div>
      </div>
    </footer>
  );
}
