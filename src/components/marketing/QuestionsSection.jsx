import { Link } from "@tanstack/react-router";

const questions = [
  {
    question: "O que o MesaOS reúne na operação?",
    answer: "PDV, mesas e comandas, cardápio por QR Code, pedidos, produção, delivery, estoque, caixa, equipe e relatórios.",
  },
  {
    question: "O cardápio do salão e o delivery usam o mesmo catálogo?",
    answer: "Os canais podem compartilhar produtos e disponibilidade. Preços por canal e configurações dependem do cadastro do estabelecimento.",
  },
  {
    question: "Como vejo os preços e limites de cada plano?",
    answer: "A seção de planos carrega os valores, limites e módulos que estão ativos no MesaOS.",
  },
  {
    question: "Como começo a usar o sistema?",
    answer: "Crie uma conta para iniciar a configuração do estabelecimento e da equipe.",
  },
];

export default function QuestionsSection() {
  return (
    <section id="perguntas" className="scroll-mt-20 border-t border-border bg-background">
      <div className="mx-auto grid w-full max-w-content gap-10 px-page py-16 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16 lg:py-24">
        <div>
          <p className="text-sm font-medium text-primary">Perguntas frequentes</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Antes de começar.
          </h2>
          <Link to="/register" className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
            Criar conta
          </Link>
        </div>
        <div className="border-t border-line-subtle">
          {questions.map(({ question, answer }) => (
            <details key={question} className="group border-b border-line-subtle">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-semibold marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {question}
                <span className="text-lg font-normal text-primary transition-transform group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="max-w-2xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
