import { Link } from "@tanstack/react-router";
import { QrCode, Bike, ArrowUpRight } from "lucide-react";

const channels = [
  {
    icon: QrCode,
    tag: "No salão",
    title: "QR Menu por mesa",
    body: "O cliente escaneia, vê o cardápio do estabelecimento e pede sem instalar nada. O pedido entra na comanda, a cozinha recebe e o consumo aparece para o garçom.",
    points: ["Pedidos adicionais na mesma comanda", "Chamados de garçom, conta e água", "Total consumido visível para o cliente"],
  },
  {
    icon: Bike,
    tag: "Em casa",
    title: "Site de delivery próprio",
    body: "Cada restaurante publica sua página com endereço próprio, carrinho, taxa por bairro, retirada e acompanhamento do pedido.",
    points: ["Taxa e pedido mínimo validados no servidor", "Entrega ou retirada", "Acompanhamento por link"],
  },
];

export default function ChannelsSection() {
  return (
    <section id="canais" className="scroll-mt-20 border-t border-border bg-surface-subtle">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-primary">Vários canais, um só catálogo</p>
            <h2 className="mt-3 text-3xl leading-tight md:text-[2.6rem]">Onde o cliente estiver, o cardápio é o mesmo.</h2>
          </div>
          <Link to="/register" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            Criar minha conta <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-12 grid border-y border-line-subtle lg:grid-cols-2">
          {channels.map((c) => (
            <article
              key={c.title}
              className="min-w-0 py-7 lg:px-8 lg:py-8 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-line-subtle lg:[&:not(:first-child)]:border-l lg:[&:not(:first-child)]:border-t-0"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-background text-primary">
                  <c.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-muted-foreground">{c.tag}</span>
              </div>
              <h3 className="mt-6 text-2xl">{c.title}</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{c.body}</p>
              <ul className="mt-6 space-y-2 border-t border-border pt-5">
                {c.points.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-[13px] text-foreground/75">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-primary" />
                    {p}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
