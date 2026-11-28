export const marketingPlans = [
  {
    name: "Starter",
    price: "R$ 49,90",
    period: "/mês",
    tagline: "Para quem está começando a organizar a casa.",
    establishments: "1 estabelecimento",
    highlight: false,
    items: ["PDV e caixa", "Mesas e comandas", "QR Menu básico", "Site público simples", "1 usuário"],
  },
  {
    name: "Professional",
    price: "R$ 99,90",
    period: "/mês",
    tagline: "O dia a dia de quem vende no salão e no delivery.",
    establishments: "Até 2 estabelecimentos",
    highlight: true,
    items: [
      "Tudo do Starter",
      "Delivery próprio com taxa por bairro",
      "Estoque compartilhado entre canais",
      "Relatórios e equipe",
      "Até 10 usuários",
    ],
  },
  {
    name: "Business",
    price: "R$ 199,90",
    period: "/mês",
    tagline: "Para redes que crescem em vários pontos.",
    establishments: "Até 5 estabelecimentos",
    highlight: false,
    items: ["Tudo do Professional", "Multiestabelecimento", "Relatórios avançados", "Produção por setor", "Auditoria completa"],
  },
  {
    name: "Enterprise",
    price: "Sob medida",
    period: "",
    tagline: "Operação própria, integrações e suporte dedicado.",
    establishments: "Limites configuráveis",
    highlight: false,
    items: ["Tudo do Business", "Limites personalizados", "Integrações de pagamento", "Suporte dedicado"],
  },
];

export const modules = [
  {
    title: "Catálogo único",
    body: "Um produto cadastrado uma vez, vendido no salão, no QR Code e no delivery. Preço por canal quando fizer sentido.",
  },
  {
    title: "Mesas e comandas",
    body: "Cada mesa com seu QR Code, pedidos adicionais, consumo em tempo real e fechamento só com saldo quitado.",
  },
  {
    title: "Pedidos em um só lugar",
    body: "Salão, delivery, PDV e garçom entram no mesmo fluxo de produção, com status operacional separado do financeiro.",
  },
  {
    title: "Estoque compartilhado",
    body: "Baixa transacional por venda, protegida contra venda acima do disponível, em qualquer canal.",
  },
  {
    title: "Caixa e pagamentos",
    body: "Pix, cartão e dinheiro com registro por transação, pagamentos parciais e valores em centavos inteiros.",
  },
  {
    title: "Assinatura administrada",
    body: "Planos, limites, teste e inadimplência controlados pelo painel central, com histórico e auditoria.",
  },
];