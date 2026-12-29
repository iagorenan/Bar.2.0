export const brl = (cents) =>
  (Number(cents || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const toCents = (value) => {
  if (typeof value === "number") return Math.round(value * 100);
  const clean = String(value || "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export const centsToInput = (cents) => (Number(cents || 0) / 100).toFixed(2).replace(".", ",");

const TZ = "America/Sao_Paulo";

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

export const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: TZ,
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) : "—";

export const orderStatus = {
  PENDING: { label: "Aguardando", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  CONFIRMED: { label: "Confirmado", tone: "bg-sky-50 text-sky-700 border-sky-200" },
  PREPARING: { label: "Em produção", tone: "bg-violet-50 text-violet-700 border-violet-200" },
  READY: { label: "Pronto", tone: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  DELIVERED: { label: "Entregue", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  COMPLETED: { label: "Concluído", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "Cancelado", tone: "bg-rose-50 text-rose-700 border-rose-200" },
};

export const paymentStatus = {
  PENDING: { label: "Em aberto", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  PARTIAL: { label: "Parcial", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  PAID: { label: "Pago", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REFUNDED: { label: "Estornado", tone: "bg-violet-50 text-violet-700 border-violet-200" },
  REFUND_REQUIRED: { label: "Devolução pendente", tone: "bg-amber-50 text-amber-800 border-amber-200" },
};

export const channelLabel = {
  DELIVERY: "Delivery",
  QR_MENU: "QR Menu",
  POS: "PDV",
  WAITER: "Garçom",
  ADMIN: "Balcão",
};

export const sectorLabel = {
  kitchen: "Cozinha",
  grill: "Churrasqueira",
  bar: "Bar",
  dessert: "Sobremesas",
  cash: "Caixa",
};

export const methodLabel = {
  pix: "Pix",
  credit: "Crédito",
  debit: "Débito",
  cash: "Dinheiro",
  voucher: "Voucher",
};

export const callLabel = {
  waiter: "Chamar garçom",
  bill: "Pagamento", 
  water: "Água",
  cutlery: "Talheres",
  cleaning: "Limpeza",
  other: "Outro",
};

export const staffRoleLabel = {
  CLIENT_OWNER: "Proprietário",
  CLIENT_ADMIN: "Administrador",
  MANAGER: "Gerente",
  CASHIER: "Caixa",
  WAITER: "Garçom",
  KITCHEN: "Produção",
};

export const subscriptionLabel = {
  TRIALING: { label: "Em teste", tone: "bg-sky-50 text-sky-700 border-sky-200" },
  ACTIVE: { label: "Ativa", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  PENDING: { label: "Pendente", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  PAST_DUE: { label: "Inadimplente", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  SUSPENDED: { label: "Suspensa", tone: "bg-rose-50 text-rose-700 border-rose-200" },
  CANCELLED: { label: "Cancelada", tone: "bg-zinc-100 text-zinc-600 border-zinc-200" },
  EXPIRED: { label: "Expirada", tone: "bg-rose-50 text-rose-700 border-rose-200" },
};

export const invoiceStatus = {
  pending: { label: "Pendente", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  paid: { label: "Paga", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  overdue: { label: "Vencida", tone: "bg-rose-50 text-rose-700 border-rose-200" },
  cancelled: { label: "Cancelada", tone: "bg-zinc-100 text-zinc-600 border-zinc-200" },
  refunded: { label: "Estornada", tone: "bg-violet-50 text-violet-700 border-violet-200" },
};

export const slugify = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
