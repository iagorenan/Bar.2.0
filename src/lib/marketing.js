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
  { title: "PDV rápido", body: "Registre vendas no balcão com produtos, adicionais, descontos e múltiplas formas de pagamento." },
  { title: "Mesas e comandas", body: "Acompanhe ocupação, consumo, transferência e fechamento de mesas em tempo real." },
  { title: "Cardápio digital", body: "Publique cardápio por QR Code com categorias, produtos, disponibilidade e pedidos do cliente." },
  { title: "Pedidos centralizados", body: "Salão, balcão e delivery entram no mesmo fluxo operacional, com status e histórico." },
  { title: "Cozinha e produção", body: "Distribua pedidos por setor, acompanhe preparo e sinalize pedidos prontos." },
  { title: "Entregas próprias", body: "Gerencie pedidos para entrega e retirada, com status e histórico da operação." },
  { title: "Estoque e fornecedores", body: "Controle entradas, saídas, ajustes, estoque mínimo e cadastro de fornecedores." },
  { title: "Caixa e financeiro", body: "Abra e feche caixa, registre pagamentos, sangrias, suprimentos e acompanhe resultados." },
  { title: "Equipe e permissões", body: "Cadastre funcionários, funções personalizadas e controle o acesso de cada operação." },
  { title: "Clientes e relacionamento", body: "Mantenha a base de clientes, histórico e informações para ações de fidelização." },
  { title: "Relatórios gerenciais", body: "Consulte vendas, produtos, desempenho e indicadores para decidir com dados reais." },
  { title: "Emissão fiscal", body: "Prepare a operação para NFC-e, NF-e e NFS-e conforme o plano e a configuração fiscal." },
  { title: "Smart POS e pagamentos", body: "Conecte terminais e controle pagamentos, respeitando os limites e add-ons do plano." },
  { title: "Integrações de delivery", body: "Centralize pedidos de canais como iFood, 99Food e Uber Eats quando habilitados." },
  { title: "Assinatura SaaS", body: "Planos, módulos, limites, cobranças e add-ons administrados em um portal central." },
  { title: "Portal multiestabelecimento", body: "Gerencie organizações, estabelecimentos, usuários e permissões com isolamento de dados." },
];

export const legacyModules = [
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