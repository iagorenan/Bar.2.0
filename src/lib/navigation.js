import {
  LayoutDashboard,
  ReceiptText,
  ShoppingCart,
  UtensilsCrossed,
  BellRing,
  Package,
  Boxes,
  ChefHat,
  Layers,
  CreditCard,
  Wallet,
  BarChart3,
  QrCode,
  Bike,
  Users,
  UserRound,
  Settings,
  BadgeCheck,
  Building2,
  Tags,
  Repeat,
  ShieldCheck,
  PlugZap,
} from "lucide-react";

const TODOS = ["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN", "CUSTOM"];
const GESTAO = ["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER"];
const FINANCEIRO = ["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER", "CASHIER"];
const DONO = ["CLIENT_OWNER", "CLIENT_ADMIN"];

export const appNav = [
  {
    group: "Operação",
    items: [
      { to: "/app/dashboard", label: "Visão geral", icon: LayoutDashboard, roles: TODOS },
      { to: "/app/live-orders", label: "Monitor de produção", icon: ChefHat, roles: TODOS },
      { to: "/app/orders", label: "Pedidos", icon: ReceiptText, roles: TODOS },
      { to: "/app/pos", label: "PDV", icon: ShoppingCart, roles: FINANCEIRO, feature: "pos" },
      { to: "/app/tables", label: "Mesas e comandas", icon: UtensilsCrossed, roles: TODOS, feature: "tables" },
      { to: "/app/waiter", label: "Atendimento", icon: BellRing, roles: TODOS },
    ],
  },
  {
    group: "Catálogo",
    items: [
      { to: "/app/products", label: "Produtos", icon: Package, roles: GESTAO },
      { to: "/app/inventory", label: "Inventário", icon: Boxes, roles: GESTAO },
      { to: "/app/categories", label: "Categorias e adicionais", icon: Layers, roles: GESTAO },
    ],
  },
  {
    group: "Financeiro",
    items: [
      { to: "/app/payments", label: "Pagamentos", icon: CreditCard, roles: FINANCEIRO },
      { to: "/app/cash", label: "Caixa", icon: Wallet, roles: FINANCEIRO },
      { to: "/app/reports", label: "Relatórios", icon: BarChart3, roles: GESTAO, feature: "reports" },
    ],
  },
  {
    group: "Canais digitais",
    items: [
      { to: "/app/qr-menu", label: "QR Menu", icon: QrCode, roles: GESTAO, feature: "qr_menu" },
      { to: "/app/delivery", label: "Delivery", icon: Bike, roles: GESTAO, feature: "delivery" },
    ],
  },
  {
    group: "Conta",
    items: [
      { to: "/app/users", label: "Equipe", icon: Users, roles: DONO, feature: "team" },
      { to: "/app/customers", label: "Clientes", icon: UserRound, roles: GESTAO, feature: "crm" },
      { to: "/app/settings", label: "Configurações", icon: Settings, roles: DONO },
      { to: "/app/settings/incidents", label: "Erros e falhas", icon: ShieldCheck, roles: DONO },
      { to: "/app/settings/integrations", label: "Integrações", icon: PlugZap, roles: DONO },
      { to: "/app/settings/subscription", label: "Minha assinatura", icon: BadgeCheck, roles: DONO },
    ],
  },
];

export const platformNav = [
  {
    group: "MesaOS",
    items: [
      { to: "/platform/dashboard", label: "Visão geral", icon: LayoutDashboard },
      { to: "/platform/organizations", label: "Organizações", icon: Building2 },
      { to: "/platform/plans", label: "Planos", icon: Tags },
      { to: "/platform/modules", label: "Módulos", icon: PlugZap },
      { to: "/platform/addons", label: "Add-ons", icon: CreditCard },
      { to: "/platform/subscriptions", label: "Assinaturas", icon: Repeat },
      { to: "/platform/invoices", label: "Cobranças", icon: ReceiptText },
      { to: "/platform/audit", label: "Auditoria", icon: ShieldCheck },
      { to: "/platform/incidents", label: "Erros e falhas", icon: ShieldCheck },
    ],
  },
];

const permissionByPath = {
  "/app/orders": "orders.view", "/app/live-orders": "orders.view", "/app/pos": "orders.create", "/app/tables": "tables.view",
  "/app/products": "products.view", "/app/categories": "categories.manage", "/app/inventory": "stock.view", "/app/stock": "stock.view",
  "/app/cash": "cash.view", "/app/reports": "reports.view", "/app/delivery": "delivery.view", "/app/users": "employees.view",
  "/app/settings": "settings.view", "/app/settings/incidents": "settings.view", "/app/settings/integrations": "settings.integrations.update", "/app/settings/subscription": "settings.view", "/app/qr-menu": "menu.qr.manage", "/app/customers": "customers.view",
};

export const canSeeItem = ({ item, staffRole, plan, permissions = [], isPlatformAdmin }) => {
  if (isPlatformAdmin) return true;
  if (item.roles && !item.roles.includes(staffRole) && !permissions.includes(permissionByPath[item.to])) return false;
  if (item.feature && plan && Array.isArray(plan.features) && plan.features.length > 0 && !plan.features.includes(item.feature)) return false;
  const requiredPermission = permissionByPath[item.to];
  return !requiredPermission || permissions.includes(requiredPermission);
};