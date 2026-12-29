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
  Printer,
  CircleDot,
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
      { to: "/app/smartpos", label: "SmartPOS", icon: CreditCard, roles: FINANCEIRO, feature: "pos" },
      { to: "/app/tables", label: "Mesas e comandas", icon: UtensilsCrossed, roles: TODOS, feature: "tables" },
      { to: "/app/waiter", label: "Atendimento", icon: BellRing, roles: TODOS },
    ],
  },
  {
    group: "Catálogo e estoque",
    items: [
      { to: "/app/products", label: "Produtos", icon: Package, roles: GESTAO },
      { to: "/app/inventory", label: "Inventário", icon: Boxes, roles: GESTAO },
      { to: "/app/stock", label: "Estoque", icon: Layers, roles: GESTAO },
      { to: "/app/categories", label: "Categorias e adicionais", icon: Tags, roles: GESTAO },
    ],
  },
  {
    group: "Financeiro",
    items: [
      { to: "/app/payments", label: "Pagamentos", icon: CreditCard, roles: FINANCEIRO },
      { to: "/app/fiscal", label: "Fiscal", icon: ReceiptText, roles: ["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER", "FISCAL"], feature: "fiscal" },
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
      { to: "/app/customers", label: "Clientes", icon: UserRound, roles: GESTAO, feature: "crm" },
      { to: "/app/users", label: "Equipe", icon: Users, roles: DONO, feature: "team" },
      {
        to: "/app/settings",
        label: "Configurações",
        icon: Settings,
        roles: DONO,
        children: [
          { to: "/app/settings/incidents", label: "Erros e falhas", icon: ShieldCheck, roles: DONO },
          { to: "/app/settings/integrations", label: "Integrações", icon: PlugZap, roles: DONO },
          { to: "/app/settings/printers", label: "Impressoras", icon: Printer, roles: DONO },
          { to: "/app/settings/subscription", label: "Minha assinatura", icon: BadgeCheck, roles: DONO },
        ],
      },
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
      { to: "/platform/vendors", label: "Vendedores e repasses", icon: Wallet },
      { to: "/platform/audit", label: "Auditoria", icon: ShieldCheck },
      { to: "/platform/incidents", label: "Erros e falhas", icon: CircleDot },
    ],
  },
];

const permissionByPath = {
  "/app/dashboard": "dashboard.view",
  "/app/orders": "orders.view",
  "/app/live-orders": "orders.view",
  "/app/pos": "orders.create",
  "/app/smartpos": "orders.create",
  "/app/tables": "tables.view",
  "/app/products": "products.view",
  "/app/categories": "categories.manage",
  "/app/inventory": "stock.view",
  "/app/stock": "stock.view",
  "/app/cash": "cash.view",
  "/app/payments": "cash.view",
  "/app/reports": "reports.view",
  "/app/delivery": "delivery.view",
  "/app/users": "employees.view",
  "/app/settings": "settings.view",
  "/app/settings/incidents": "settings.view",
  "/app/settings/integrations": "settings.integrations.update",
  "/app/settings/printers": "settings.printers.view",
  "/app/settings/subscription": "settings.view",
  "/app/qr-menu": "menu.qr.manage",
  "/app/customers": "customers.view",
  "/app/fiscal": "fiscal.view",
};

export function canSeeItem({ item, staffRole, plan, permissions = [] }) {
  const requiredPermission = permissionByPath[item.to];
  if (item.roles?.length && !item.roles.includes(staffRole) && !permissions.includes(requiredPermission)) return false;
  if (requiredPermission && !permissions.includes(requiredPermission)) return false;
  if (item.feature && plan && Array.isArray(plan.features) && plan.features.length > 0 && !plan.features.includes(item.feature)) return false;
  return true;
}

export function getVisibleAppNav({ staffRole, plan, permissions = [] }) {
  return appNav.map((group) => ({
    ...group,
    items: group.items.flatMap((item) => {
      const visible = canSeeItem({ item, staffRole, plan, permissions });
      const children = (item.children || []).filter((child) => canSeeItem({ item: child, staffRole, plan, permissions }));
      if (!visible && children.length === 0) return [];
      return [{ ...item, visible, children }];
    }),
  })).filter((group) => group.items.length > 0);
}

export function flattenNavigation(groups) {
  return groups.flatMap((group) => group.items.flatMap((item) => [
    ...(item.visible === false ? [] : [{ ...item, group: group.group }]),
    ...(item.children || []).map((child) => ({ ...child, group: group.group, parent: item })),
  ]));
}

export function getNavigationTrail(pathname, groups) {
  const items = flattenNavigation(groups);
  const item = items.find((entry) => entry.to === pathname)
    || items.filter((entry) => pathname.startsWith(`${entry.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
  if (!item) return [];
  return [
    { label: item.group },
    ...(item.parent ? [{ label: item.parent.label, to: item.parent.to }] : []),
    { label: item.label, to: item.to },
  ];
}
