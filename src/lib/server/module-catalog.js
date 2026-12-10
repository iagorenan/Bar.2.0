export const MODULE_CATALOG = [
  { key: "pos", name: "PDV", description: "Vendas, pedidos e recebimentos no balcão.", group: "Operação" },
  { key: "tables", name: "Mesas e comandas", description: "Gestão de mesas, comandas e QR Codes.", group: "Operação" },
  { key: "qr_menu", name: "Cardápio digital", description: "Cardápio digital e pedidos por QR Code.", group: "Canais" },
  { key: "delivery", name: "Entregas próprias", description: "Pedidos para entrega e retirada.", group: "Canais" },
  { key: "stock", name: "Estoque", description: "Controle de estoque e movimentações.", group: "Gestão" },
  { key: "reports", name: "Relatórios", description: "Indicadores e relatórios operacionais.", group: "Gestão" },
  { key: "fiscal", name: "Emissão fiscal", description: "Emissão de NFC-e, NF-e e NFS-e.", group: "Fiscal" },
  { key: "team", name: "Equipe", description: "Usuários, cargos e permissões.", group: "Gestão" },
  { key: "printing", name: "Impressão térmica", description: "Impressão de comandas e comprovantes.", group: "Operação" },
  { key: "smartpos", name: "Smart POS", description: "Pagamentos e operações ConnectTEF.", group: "Financeiro" },
  { key: "payments", name: "Pagamentos", description: "Controle de pagamentos e caixa.", group: "Financeiro" },
  { key: "integration:ifood", providerKey: "ifood", name: "iFood", description: "Pedidos, eventos e status da loja iFood.", group: "Integrações" },
  { key: "integration:uber_eats", providerKey: "uber_eats", name: "Uber Eats", description: "Conexão com o Uber Eats.", group: "Integrações" },
  { key: "integration:99food", providerKey: "99food", name: "99Food", description: "Conexão com o 99Food.", group: "Integrações" },
];

export const INTEGRATION_MODULES = MODULE_CATALOG.filter((item) => item.key.startsWith("integration:"));

export const MODULE_GROUPS = [
  "Operação",
  "Canais",
  "Gestão",
  "Fiscal",
  "Financeiro",
  "Integrações",
];

export function getModuleKeyByProviderKey(providerKey) {
  const module = MODULE_CATALOG.find((item) => item.providerKey === providerKey);
  return module?.key;
}