import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { buildOrderLines, cleanLines, commitStock, orderCode, restoreStock, tabCode } from "@/lib/order-core";
import { slugify } from "@/lib/format";
import { withTransaction } from "@/lib/db.server";
import { requireTenantAccess, assertTenantLimit } from "@/lib/server/entitlements";
import { getEffectivePermissions, hasPermission } from "@/lib/server/authorization";
import { registerSmartPosTerminal } from "@/lib/server/terminals";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const DAY = 86400000;

const itemSchema = z.object({
  product_id: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(99),
  addons: z.array(z.string().max(80)).max(20).optional(),
  notes: z.string().max(240).optional(),
});

async function memberContext(service, userId, moduleKey = "", { allowInactive = false } = {}) {
  const me = await service.entities.User.get(userId);
  if (!me) throw fail("Usuário não encontrado.", 403);
  if (!allowInactive && me.role !== "admin") await requireTenantAccess(service, me, moduleKey);
  const authorization = me.role === "admin" ? { permissions: new Set() } : await getEffectivePermissions(service, me);
  return {
    me,
    permissions: authorization.permissions,
    isPlatformAdmin: me.role === "admin",
    organizationId: me.organization_id || "",
    establishmentId: me.establishment_id || "",
    staffRole: me.staff_role || "",
  };
}

const canManage = (ctx) =>
  ctx.isPlatformAdmin || ctx.permissions.has("workspace.manage");
const canOperate = (ctx) => canManage(ctx) || ctx.permissions.has("orders.create") || ctx.permissions.has("cash.payment");
const requireOperation = async (service, ctx, permissions, fallback = false) => {
  if (ctx.isPlatformAdmin) return;
  const required = Array.isArray(permissions) ? permissions : [permissions];
  const allowed = await Promise.all(required.map((permission) => hasPermission(service, ctx.me, permission)));
  if (allowed.some(Boolean)) return;
  if (fallback) return;
  throw fail("Sem permissão para realizar esta operação.", 403);
};
const requireWorkspace = (ctx) => {
  if (!ctx.organizationId || !ctx.establishmentId) throw fail("Usuário sem estabelecimento ativo.", 403);
};

export const createDiningTable = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    label: z.string().trim().min(1).max(40),
    seats: z.number().int().min(1).max(100).default(4),
  }))
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "tables");
    if (!canManage(ctx) && !["CASHIER", "WAITER"].includes(ctx.staffRole)) throw fail("Sem permissão para criar mesas.", 403);
    if (!ctx.organizationId || !ctx.establishmentId) throw fail("Seu usuário ainda não está vinculado a um estabelecimento.", 403);
    const table = await service.entities.DiningTable.create({
      organization_id: ctx.organizationId,
      establishment_id: ctx.establishmentId,
      label: data.label,
      seats: data.seats,
      status: "free",
      qr_token: crypto.randomUUID().replace(/-/g, ""),
      qr_revoked: false,
    });
    return table;
  });

export const deleteDiningTable = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tableId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const ctx = await memberContext(db, context.user.id, "tables");
    requireWorkspace(ctx);
    if (!canManage(ctx)) throw fail("Somente gerentes podem excluir mesas.", 403);
    return withTransaction(async (tx) => {
      const table = await tx.entities.DiningTable.get(data.tableId);
      if (table.organization_id !== ctx.organizationId || table.establishment_id !== ctx.establishmentId) throw fail("Mesa de outro estabelecimento.", 403);
      const openTabs = await tx.entities.Tab.filter({ table_id: table.id, status: "open" });
      if (openTabs.length) throw fail("Feche a comanda antes de excluir a mesa.");
      return tx.entities.DiningTable.delete(table.id);
    });
  });

export const regenerateDiningTableQr = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tableId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const ctx = await memberContext(db, context.user.id, "tables");
    requireWorkspace(ctx);
    if (!canManage(ctx)) throw fail("Somente gerentes podem renovar QR Codes.", 403);
    const table = await db.entities.DiningTable.get(data.tableId);
    if (table.organization_id !== ctx.organizationId || table.establishment_id !== ctx.establishmentId) throw fail("Mesa de outro estabelecimento.", 403);
    const updated = await db.entities.DiningTable.update(table.id, { qr_token: crypto.randomUUID().replace(/-/g, ""), qr_revoked: false });
    return { qr_token: updated.qr_token };
  });

export const provisionWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({
    organizationName: z.string().trim().min(2).max(120),
    document: z.string().max(30).optional(),
    establishmentName: z.string().trim().min(2).max(120),
    city: z.string().max(80).optional(),
    planId: z.string().max(64).optional(),
  }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await service.entities.User.get(context.user.id);
    if (!me) throw fail("User not found.", 403);
    if (me.organization_id) throw fail("This account already belongs to an organization.", 409);
    const plans = await service.entities.Plan.list({ sort: "sort_order" });
    const activePlans = plans.filter((item) => item.status === "active");
    const plan = data.planId ? activePlans.find((item) => item.id === data.planId) : activePlans[0];
    if (!plan) throw fail("No commercial plan is available.", 404);
    if (Number(plan.establishment_limit || 0) < 1 || Number(plan.user_limit || 0) < 1) throw fail("Plan limits do not allow provisioning.", 409);

    return withTransaction(async (tx) => {
      const lockedUser = await tx.entities.User.get(me.id);
      if (lockedUser.organization_id) throw fail("This account already belongs to an organization.", 409);
      const organization = await tx.entities.Organization.create({ organization_id: "pending", legal_name: data.organizationName, trade_name: data.organizationName, document: data.document || "", email: me.email, status: "active" });
      await tx.entities.Organization.update(organization.id, { organization_id: organization.id });
      const base = slugify(data.establishmentName) || "restaurante";
      let slug = base;
      let attempt = 1;
      while ((await tx.entities.Establishment.filter({ slug })).length > 0) slug = `${base}-${attempt++}`;
      const establishment = await tx.entities.Establishment.create({
        organization_id: organization.id, name: data.establishmentName, slug, city: data.city || "", description: "", primary_color: "#BC4A22", is_open: true, status: "active", storefront_enabled: true, delivery_enabled: true, pickup_enabled: true, qr_menu_enabled: true, delivery_fee_cents: 0, minimum_order_cents: 0, estimated_delivery_minutes: 40, delivery_zones: [], payment_cash_enabled: true, payment_card_enabled: true, payment_pix_enabled: true,
      });
      const trialDays = Number(plan.trial_days ?? 14);
      const start = new Date();
      const trialEnd = new Date(start.getTime() + trialDays * DAY);
      await tx.entities.Subscription.create({ organization_id: organization.id, organization_name: data.organizationName, plan_id: plan.id, plan_name: plan.name, status: "TRIALING", billing_cycle: "monthly", amount_cents: Number(plan.monthly_price_cents || 0), provider: "manual", started_at: start.toISOString(), current_period_start: start.toISOString(), current_period_end: trialEnd.toISOString(), next_billing_at: trialEnd.toISOString(), trial_ends_at: trialEnd.toISOString() });
      await tx.entities.Category.create({ organization_id: organization.id, establishment_id: establishment.id, name: "Geral", sort_order: 0, active: true });
      await tx.entities.User.update(me.id, { organization_id: organization.id, establishment_id: establishment.id, staff_role: "CLIENT_OWNER" });
      await tx.entities.PlatformAuditLog.create({ organization_id: organization.id, actor_email: me.email, actor_id: me.id, action: "ORGANIZATION_PROVISIONED", resource_type: "Organization", resource_id: organization.id, metadata: `Plan ${plan.name}; trial ${trialDays} days` });
      return { organizationId: organization.id, establishmentId: establishment.id, slug };
    });
  });

export const inviteStaff = createServerFn({ method: "POST" })
  .validator(
    z.object({
      email: z.string().email().max(120),
      staffRole: z.enum(["CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN"]),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "team");
    if (!canManage(ctx)) throw fail("Você não tem permissão para convidar funcionários.", 403);
    if (!ctx.organizationId) throw fail("Provisione seu restaurante antes de convidar a equipe.");

    if (data.staffRole === "CLIENT_ADMIN" && !["CLIENT_OWNER", "CLIENT_ADMIN"].includes(ctx.staffRole))
      throw fail("Somente o dono ou administrador pode conceder o perfil de administrador.", 403);

    return withTransaction(async (tx) => {
      await tx.entities.Organization.get(ctx.organizationId);
      const users = await tx.entities.User.filter({ email: data.email.toLowerCase() }, { limit: 1 });
      const invited = users[0];
      if (!invited) throw fail("A pessoa precisa criar uma conta antes de ser vinculada. Convites por e-mail ainda nao estao configurados.", 409);
      if (invited.role === "admin") throw fail("Uma conta da equipe MesaOS nao pode ser atribuida a equipe do restaurante.", 409);
      if (invited.organization_id && invited.organization_id !== ctx.organizationId)
        throw fail("Este e-mail ja esta vinculado a outra organizacao.", 409);
      const members = await tx.entities.User.filter({ organization_id: ctx.organizationId });
      if (!invited.organization_id) await assertTenantLimit(tx, ctx.organizationId, "user_limit", members.length + 1);
      await tx.entities.User.update(invited.id, {
        organization_id: ctx.organizationId,
        establishment_id: ctx.establishmentId,
        staff_role: data.staffRole,
      });
      return { ok: true, assigned: true };
    });
  });

export const updateOperationalOrder = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(64), status: z.enum(["CONFIRMED", "PREPARING", "READY", "DELIVERED", "COMPLETED", "CANCELLED"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const ctx = await memberContext(db, context.user.id, "pos");
    if (!canOperate(ctx)) throw fail("Sem permissão para alterar pedidos.", 403);
    requireWorkspace(ctx);
    return withTransaction(async (tx) => {
      const order = await tx.entities.Order.get(data.id);
      if (!order || order.organization_id !== ctx.organizationId || order.establishment_id !== ctx.establishmentId) throw fail("Pedido não encontrado.", 404);
      const transitions = { CONFIRMED: ["PREPARING", "CANCELLED"], PREPARING: ["READY", "CANCELLED"], READY: ["DELIVERED", "COMPLETED", "CANCELLED"], DELIVERED: ["COMPLETED"], PENDING: ["CONFIRMED", "CANCELLED"] };
      if (order.status !== data.status && !(transitions[order.status] || []).includes(data.status)) throw fail("Essa alteração de situação não é permitida.");
      if (data.status === "CANCELLED" && order.status !== "CANCELLED") {
        const payments = await tx.entities.Payment.filter({ order_id: order.id, status: "PAID" });
        for (const payment of payments) {
          if (payment.organization_id !== ctx.organizationId || payment.establishment_id !== ctx.establishmentId) continue;
          await tx.entities.Payment.update(payment.id, { status: "REFUNDED", refunded_at: new Date().toISOString(), refund_reason: "Pedido cancelado" });
          if (payment.cash_session_id) {
            const session = await tx.entities.CashSession.get(payment.cash_session_id).catch(() => null);
            if (session && session.organization_id === ctx.organizationId && session.establishment_id === ctx.establishmentId) await tx.entities.CashSession.update(session.id, { sales_cents: Math.max(0, Number(session.sales_cents || 0) - Number(payment.amount_cents || 0)), cash_sales_cents: Math.max(0, Number(session.cash_sales_cents || 0) - (payment.method === "cash" ? Number(payment.amount_cents || 0) : 0)) });
          }
        }
        await tx.entities.Order.update(order.id, { payment_status: "REFUNDED", paid_cents: 0 });
        await restoreStock(tx, order.items || []);
      }
      return tx.entities.Order.update(order.id, { status: data.status });
    });
  });

export const createStaffOrder = createServerFn({ method: "POST" })
  .validator(
    z.object({
      channel: z.enum(["POS", "WAITER", "ADMIN"]),
      items: z.array(itemSchema).min(1).max(80),
      tableId: z.string().max(64).optional(),
      deliveryType: z.enum(["dine_in", "pickup", "delivery"]).optional(),
      customerName: z.string().max(80).optional(),
      notes: z.string().max(300).optional(),
      discountCents: z.number().int().min(0).max(100000000).optional(),
      paymentMethod: z.enum(["pix", "credit", "debit", "cash", "voucher"]).optional(),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "pos");
    requireWorkspace(ctx);
    if (!canOperate(ctx)) throw fail("Sem permissão para registrar pedidos.", 403);
    const establishment = await service.entities.Establishment.get(ctx.establishmentId).catch(() => null);
    if (!establishment || establishment.organization_id !== ctx.organizationId)
      throw fail("Estabelecimento não encontrado.", 403);

    const { lines, subtotalCents } = await buildOrderLines(service, {
      establishmentId: establishment.id,
      channel: data.channel === "WAITER" ? "WAITER" : "POS",
      rawItems: data.items,
    });

    const discount = Math.min(Number(data.discountCents || 0), subtotalCents);
    if (discount > 0 && !canManage(ctx))
      throw fail("Desconto exige autorização de gerente.", 403);

    return withTransaction(async (tx) => {
    let tab = null;
    if (data.tableId) {
      const table = await tx.entities.DiningTable.get(data.tableId);
      if (!table || table.organization_id !== ctx.organizationId || table.establishment_id !== ctx.establishmentId) throw fail("Mesa fora do estabelecimento ativo.", 403);
      const openTabs = await tx.entities.Tab.filter({ table_id: data.tableId, status: "open" });
      tab = openTabs[0];
      if (!tab) {
        tab = await tx.entities.Tab.create({
          organization_id: establishment.organization_id,
          establishment_id: establishment.id,
          table_id: table.id,
          table_label: table.label,
          code: tabCode(),
          status: "open",
          subtotal_cents: 0,
          paid_cents: 0,
          session_token: crypto.randomUUID(),
          opened_at: new Date().toISOString(),
        });
        await tx.entities.DiningTable.update(table.id, { status: "occupied" });
      }
    }

    const total = Math.max(0, subtotalCents - discount);
    const order = await tx.entities.Order.create({
      organization_id: establishment.organization_id,
      establishment_id: establishment.id,
      code: orderCode(),
      channel: data.channel,
      status: "CONFIRMED",
      payment_status: "PENDING",
      delivery_type: data.deliveryType || (tab ? "dine_in" : "pickup"),
      tab_id: tab?.id || "",
      table_label: tab?.table_label || "",
      items: cleanLines(lines),
      subtotal_cents: subtotalCents,
      delivery_fee_cents: 0,
      discount_cents: discount,
      total_cents: total,
      paid_cents: 0,
      customer_name: data.customerName || "",
      payment_method: data.paymentMethod || "",
      notes: data.notes || "",
      access_token: crypto.randomUUID(),
      created_by_name: ctx.me.full_name || ctx.me.email,
    });

    await commitStock(tx, lines);

    if (tab) {
      await tx.entities.Tab.update(tab.id, {
        subtotal_cents: Number(tab.subtotal_cents || 0) + total,
      });
    }

    return { id: order.id, code: order.code, totalCents: total, tabId: tab?.id || "" };
    });
  });

export const requestSmartPosPayment = createServerFn({ method: "POST" })
  .validator(z.object({ orderId: z.string().max(64).optional(), tabId: z.string().max(64).optional(), amountCents: z.number().int().min(1).max(100000000), method: z.enum(["credit", "debit"]), idempotencyKey: z.string().uuid() }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "smartpos");
    requireWorkspace(ctx);
    if (!canOperate(ctx)) throw fail("Seu perfil não pode solicitar pagamentos.", 403);
    if (Boolean(data.orderId) === Boolean(data.tabId)) throw fail("Informe somente um pedido ou uma comanda.");
    const establishment = await service.entities.Establishment.get(ctx.establishmentId);
    const organization = await service.entities.Organization.get(ctx.organizationId);
    if (!establishment || establishment.organization_id !== ctx.organizationId) throw fail("Estabelecimento inválido.", 403);
    const smartposId = establishment.connecttef_smartpos_id || process.env.CONNECTTEF_SMARTPOS_ID || "";
    const documentoCliente = organization?.connecttef_document || establishment.connecttef_document || process.env.CONNECTTEF_DOCUMENT || "";
    const apiKey = process.env.CONNECTTEF_API_KEY || organization?.connecttef_api_key || "";
    if (!smartposId || !documentoCliente) throw fail("Cadastre o Smart POS e o documento ConnectTEF antes de solicitar pagamentos.", 400);
    if (!apiKey) throw fail("Configure a API Key ConnectTEF para esta organização.", 503);
    const prepared = await withTransaction(async (tx) => {
      const prior = (await tx.entities.Payment.filter({ idempotency_key: data.idempotencyKey }))[0];
      if (prior) {
        if (prior.organization_id !== ctx.organizationId || prior.establishment_id !== ctx.establishmentId) throw fail("Chave de idempotência já utilizada.", 409);
        if (prior.order_id !== (data.orderId || "") || prior.tab_id !== (data.tabId || "") || Number(prior.amount_cents) !== data.amountCents || prior.method !== data.method) throw fail("A chave de idempotência já foi usada para outra cobrança.", 409);
        return { replay: { paymentId: prior.id, referencia: prior.provider_transaction_id, replayed: true } };
      }
      const target = data.orderId ? await tx.entities.Order.get(data.orderId).catch(() => null) : await tx.entities.Tab.get(data.tabId).catch(() => null);
      if (!target || target.organization_id !== ctx.organizationId || target.establishment_id !== ctx.establishmentId) throw fail(data.orderId ? "Pedido de outro estabelecimento." : "Comanda de outro estabelecimento.", 403);
      await registerSmartPosTerminal(tx, ctx.organizationId, ctx.establishmentId, smartposId);
      const balance = data.orderId ? Number(target.total_cents || 0) - Number(target.paid_cents || 0) : Number(target.subtotal_cents || 0) - Number(target.paid_cents || 0);
      if (balance <= 0) throw fail("Este saldo já está quitado.");
      const pending = await tx.entities.Payment.filter({
        [data.orderId ? "order_id" : "tab_id"]: target.id,
        status: { $in: ["PENDING", "PROCESSING", "REQUIRES_RECONCILIATION"] },
      });
      const reserved = pending.reduce((sum, item) => sum + Number(item.amount_cents || 0), 0);
      if (data.amountCents > balance - reserved) throw fail(reserved ? "O saldo disponível já está reservado por uma cobrança Smart POS pendente." : "O valor é maior que o saldo devedor.");
      const reference = crypto.randomUUID();
      const sessions = await tx.entities.CashSession.filter({ organization_id: ctx.organizationId, establishment_id: ctx.establishmentId, status: "open" });
      const payment = await tx.entities.Payment.create({ organization_id: ctx.organizationId, establishment_id: ctx.establishmentId, order_id: data.orderId || "", tab_id: data.tabId || "", amount_cents: data.amountCents, currency: "BRL", method: data.method, provider: "connecttef", status: "PENDING", provider_transaction_id: reference, idempotency_key: data.idempotencyKey, cash_session_id: sessions[0]?.id || "", received_by: ctx.me.full_name || ctx.me.email, notes: "Pagamento aguardando confirmação do Smart POS." });
      return { reference, payment };
    });
    if (prepared.replay) return prepared.replay;
    const { payment, reference } = prepared;
    try {
      const response = await fetch(`${establishment.connecttef_api_base_url || process.env.CONNECTTEF_API_BASE_URL || "https://api.connecttef.com.br"}/v1/payments`, { method: "POST", headers: { "x-api-key": apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ referencia: reference, documentoCliente, smartposId, valorCentavos: data.amountCents, formaPagamento: data.method === "credit" ? "credito" : "debito", parcelas: 1, modoExecucao: "imediato", comprovante: { imprimir: { cliente: true, loja: true }, visualizar: { cliente: false, loja: false } } }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw fail(result?.erro?.mensagem || result?.message || result?.error || `ConnectTEF respondeu HTTP ${response.status}.`, response.status >= 500 ? 502 : 400);
      await service.entities.Payment.update(payment.id, { notes: JSON.stringify({ connecttef: result, referencia: reference }) });
      return { paymentId: payment.id, referencia: reference, accepted: true };
    } catch (error) {
      await service.entities.Payment.update(payment.id, { status: error.status && error.status < 500 ? "FAILED" : "REQUIRES_RECONCILIATION", notes: error.message });
      throw error;
    }
  });

export const registerPayment = createServerFn({ method: "POST" })
  .validator(
    z.object({
      orderId: z.string().max(64).optional(),
      tabId: z.string().max(64).optional(),
      amountCents: z.number().int().min(1).max(100000000),
      method: z.enum(["pix", "credit", "debit", "cash", "voucher"]),
      idempotencyKey: z.string().uuid().optional(),
      notes: z.string().max(240).optional(),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "pos");
    requireWorkspace(ctx);
    if (Boolean(data.orderId) === Boolean(data.tabId)) throw fail("Informe somente um pedido ou uma comanda.");
    if (!canOperate(ctx))
      throw fail("Seu perfil não pode registrar pagamentos.", 403);
    // Gera chave de idempotencia no servidor quando nao for fornecida pelo cliente.
    const idempotencyKey = data.idempotencyKey || crypto.randomUUID();
    return withTransaction(async (tx) => {
    const prior = await tx.entities.Payment.filter({ idempotency_key: idempotencyKey });
    if (prior[0]) {
      const priorPayment = prior[0];
      if (priorPayment.organization_id !== ctx.organizationId || priorPayment.establishment_id !== ctx.establishmentId || priorPayment.order_id !== (data.orderId || "") || priorPayment.tab_id !== (data.tabId || "") || Number(priorPayment.amount_cents) !== data.amountCents || priorPayment.method !== data.method) throw fail("Chave de idempotencia ja utilizada em outra operacao.", 409);
      return { ok: true, paymentId: priorPayment.id, tabClosed: false, replayed: true };
    }
    const sessions = await tx.entities.CashSession.filter({ organization_id: ctx.organizationId, establishment_id: ctx.establishmentId, status: "open" });
    const cashSession = sessions[0] || null;
    if (data.method === "cash" && !cashSession)
      throw fail("Abra o caixa antes de registrar pagamento em dinheiro.");

    let order = null;
    let tab = null;
    let outstanding = 0;

    if (data.orderId) {
      order = await tx.entities.Order.get(data.orderId);
      if (!order || order.organization_id !== ctx.organizationId || order.establishment_id !== ctx.establishmentId) throw fail("Pedido de outro estabelecimento.", 403);
      outstanding = Number(order.total_cents || 0) - Number(order.paid_cents || 0);
    } else {
      tab = await tx.entities.Tab.get(data.tabId);
      if (!tab || tab.organization_id !== ctx.organizationId || tab.establishment_id !== ctx.establishmentId) throw fail("Comanda de outro estabelecimento.", 403);
      outstanding = Number(tab.subtotal_cents || 0) - Number(tab.paid_cents || 0);
    }

    const replay = await tx.entities.Payment.filter({ idempotency_key: data.idempotencyKey });
    if (replay[0]) {
      const priorPayment = replay[0];
      if (priorPayment.organization_id !== ctx.organizationId || priorPayment.establishment_id !== ctx.establishmentId || priorPayment.order_id !== (data.orderId || "") || priorPayment.tab_id !== (data.tabId || "") || Number(priorPayment.amount_cents) !== data.amountCents || priorPayment.method !== data.method) throw fail("Chave de idempotencia ja utilizada em outra operacao.", 409);
      return { ok: true, paymentId: priorPayment.id, tabClosed: false, replayed: true };
    }
    if (outstanding <= 0) throw fail("Este saldo já está quitado.");
    if (data.amountCents > outstanding) throw fail("O valor é maior que o saldo devedor.");

    const payment = await tx.entities.Payment.create({
      organization_id: ctx.organizationId,
      establishment_id: ctx.establishmentId,
      order_id: data.orderId || "",
      tab_id: data.tabId || "",
      amount_cents: data.amountCents,
      currency: "BRL",
      method: data.method,
      provider: "cash",
      status: "PAID",
      idempotency_key: idempotencyKey,
      cash_session_id: cashSession?.id || "",
      received_by: ctx.me.full_name || ctx.me.email,
      paid_at: new Date().toISOString(),
      notes: data.notes || "",
    });

    if (cashSession) {
      await tx.entities.CashSession.update(cashSession.id, {
        sales_cents: Number(cashSession.sales_cents || 0) + data.amountCents,
        cash_sales_cents:
          Number(cashSession.cash_sales_cents || 0) + (data.method === "cash" ? data.amountCents : 0),
      });
    }

    let tabClosed = false;

    if (order) {
      const paid = Number(order.paid_cents || 0) + data.amountCents;
      await tx.entities.Order.update(order.id, {
        paid_cents: paid,
        payment_status: paid >= Number(order.total_cents || 0) ? "PAID" : "PARTIAL",
      });
      if (order.tab_id) {
        const tabOfOrder = await tx.entities.Tab.get(order.tab_id).catch(() => null);
        if (tabOfOrder && tabOfOrder.organization_id === ctx.organizationId && tabOfOrder.establishment_id === ctx.establishmentId) {
          const tabPaid = Number(tabOfOrder.paid_cents || 0) + data.amountCents;
          const tabClosedNow = tabPaid >= Number(tabOfOrder.subtotal_cents || 0);
          await tx.entities.Tab.update(tabOfOrder.id, {
            paid_cents: tabPaid,
            ...(tabClosedNow ? { status: "closed", closed_at: new Date().toISOString() } : {}),
          });
          if (tabClosedNow) {
            tabClosed = true;
            const table = await tx.entities.DiningTable.get(tabOfOrder.table_id).catch(() => null);
            if (table && table.organization_id === ctx.organizationId && table.establishment_id === ctx.establishmentId) await tx.entities.DiningTable.update(table.id, { status: "free" });
            const tabOrders = await tx.entities.Order.filter({ tab_id: tabOfOrder.id });
            for (const tabOrder of tabOrders) if (tabOrder.status !== "CANCELLED") await tx.entities.Order.update(tabOrder.id, { payment_status: "PAID" });
          }
        }
      }
    } else {
      const paid = Number(tab.paid_cents || 0) + data.amountCents;
      const due = Number(tab.subtotal_cents || 0) - paid;
      const closing = due <= 0;
      await tx.entities.Tab.update(tab.id, {
        paid_cents: paid,
        ...(closing ? { status: "closed", closed_at: new Date().toISOString() } : {}),
      });
      if (closing) {
        tabClosed = true;
        const table = await tx.entities.DiningTable.get(tab.table_id).catch(() => null);
        if (table && table.organization_id === ctx.organizationId && table.establishment_id === ctx.establishmentId) await tx.entities.DiningTable.update(table.id, { status: "free" });
        const tabOrders = await tx.entities.Order.filter({ tab_id: tab.id });
        for (const tabOrder of tabOrders) if (tabOrder.status !== "CANCELLED") await tx.entities.Order.update(tabOrder.id, { payment_status: "PAID" });
      }
    }

    return { ok: true, paymentId: payment.id, tabClosed };
    });
  });

export const switchTable = createServerFn({ method: "POST" })
  .validator(z.object({ tableId: z.string().max(64), action: z.enum(["free", "reserved", "occupied"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "tables");
    requireWorkspace(ctx);
    if (!canOperate(ctx)) throw fail("Sem permissão para alterar mesas.", 403);
    return withTransaction(async (tx) => {
    const table = await tx.entities.DiningTable.get(data.tableId);
    if (!table || table.organization_id !== ctx.organizationId || table.establishment_id !== ctx.establishmentId) throw fail("Mesa de outro estabelecimento.", 403);
    if (data.action === "free") {
      const openTabs = await tx.entities.Tab.filter({ table_id: table.id, status: "open" });
      if (openTabs[0])
        throw fail("Feche a comanda antes de liberar a mesa (registre o pagamento do saldo).");
    }
    await tx.entities.DiningTable.update(table.id, { status: data.action });
    return { ok: true };
    });
  });

export const openCashSession = createServerFn({ method: "POST" })
  .validator(z.object({ openingCents: z.number().int().min(0).max(100000000) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "pos");
    requireWorkspace(ctx);
    if (!canManage(ctx) && ctx.staffRole !== "CASHIER") throw fail("Sem permissão para abrir o caixa.", 403);
    return withTransaction(async (tx) => {
    await tx.entities.Establishment.get(ctx.establishmentId);
    const lockedSessions = await tx.entities.CashSession.filter({ organization_id: ctx.organizationId, establishment_id: ctx.establishmentId, status: "open" });
    if (lockedSessions[0]) return { id: lockedSessions[0].id, alreadyOpen: true };
    const session = await tx.entities.CashSession.create({
      organization_id: ctx.organizationId,
      establishment_id: ctx.establishmentId,
      status: "open",
      opening_cents: data.openingCents,
      sales_cents: 0,
      cash_sales_cents: 0,
      opened_by: ctx.me.full_name || ctx.me.email,
      opened_at: new Date().toISOString(),
    });
    return { id: session.id, alreadyOpen: false };
    });
  });

export const closeCashSession = createServerFn({ method: "POST" })
  .validator(z.object({ sessionId: z.string().max(64), closingCents: z.number().int().min(0).max(100000000) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "pos");
    if (!canManage(ctx) && ctx.staffRole !== "CASHIER") throw fail("Sem permissão para fechar o caixa.", 403);
    const session = await service.entities.CashSession.get(data.sessionId);
    if (session.organization_id !== ctx.organizationId || session.establishment_id !== ctx.establishmentId) throw fail("Caixa de outro estabelecimento.", 403);
    if (session.status === "closed") throw fail("Este caixa já está fechado.");

    requireWorkspace(ctx);
    const expected = await withTransaction(async (tx) => {
    const locked = await tx.entities.CashSession.get(session.id);
    if (!locked || locked.organization_id !== ctx.organizationId || locked.establishment_id !== ctx.establishmentId) throw fail("Caixa de outro estabelecimento.", 403);
    if (locked.status === "closed") throw fail("Este caixa já está fechado.");
    const expectedLocked = Number(locked.opening_cents || 0) + Number(locked.cash_sales_cents || 0);
    await tx.entities.CashSession.update(locked.id, {
      status: "closed",
      closing_cents: data.closingCents,
      expected_cents: expectedLocked,
      closed_by: ctx.me.full_name || ctx.me.email,
      closed_at: new Date().toISOString(),
    });
    return expectedLocked;
    });
    return { ok: true, expected, difference: data.closingCents - expected };
  });

export const changePlan = createServerFn({ method: "POST" })
  .validator(z.object({ planId: z.string().min(1).max(64), billingCycle: z.enum(["monthly", "annual"]) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "", { allowInactive: true });
    if (ctx.staffRole !== "CLIENT_OWNER" && ctx.staffRole !== "CLIENT_ADMIN" && !ctx.isPlatformAdmin)
      throw fail("Apenas o proprietário ou administrador da organização pode alterar o plano.", 403);
    if (!ctx.organizationId) throw fail("Conta sem organizacao vinculada.", 403);
    const plan = await service.entities.Plan.get(data.planId).catch(() => null);
    if (!plan || plan.status === "archived") throw fail("Plano comercial indisponivel.", 404);
    const amount = Number(data.billingCycle === "annual" ? plan.annual_price_cents || 0 : plan.monthly_price_cents || 0);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw fail("Este plano nao tem preco configurado. Fale com o suporte.");
    return withTransaction(async (tx) => {
      const subscriptions = await tx.entities.Subscription.filter({ organization_id: ctx.organizationId });
      const subscription = subscriptions[0];
      if (!subscription) throw fail("Assinatura nao encontrada.");
      const invoice = await tx.entities.SubscriptionInvoice.create({
        organization_id: ctx.organizationId,
        subscription_id: subscription.id,
        reference: `Mudanca para ${plan.name}`,
        amount_cents: amount,
        currency: "BRL",
        status: "pending",
        due_at: new Date(Date.now() + 3 * DAY).toISOString(),
        requested_plan_id: plan.id,
        requested_billing_cycle: data.billingCycle,
        notes: "Mudanca de plano pendente de pagamento.",
      });
      await tx.entities.PlatformAuditLog.create({
        organization_id: ctx.organizationId,
        actor_email: ctx.me.email,
        actor_id: ctx.me.id,
        action: "PLAN_CHANGE_REQUESTED",
        resource_type: "Subscription",
        resource_id: subscription.id,
        metadata: `${subscription.plan_name || ""} -> ${plan.name} (${data.billingCycle})`,
      });
      return { ok: true, invoiceId: invoice.id, amountCents: amount };
    });
  });

export const adjustStock = createServerFn({ method: "POST" })
  .validator(
    z.object({
      productId: z.string().max(64),
      quantity: z.number().int().min(1).max(100000),
      direction: z.enum(["in", "out"]),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const ctx = await memberContext(service, context.user.id, "stock");
    if (!canManage(ctx) && ctx.staffRole !== "CASHIER")
      throw fail("Seu perfil não pode ajustar o estoque.", 403);

    return withTransaction(async (tx) => {
    const product = await tx.entities.Product.get(data.productId);
    if (!product || product.organization_id !== ctx.organizationId || product.establishment_id !== ctx.establishmentId) throw fail("Produto de outro estabelecimento.", 403);
    const current = Number(product.stock_quantity || 0);
    const next = data.direction === "in" ? current + data.quantity : current - data.quantity;
    if (next < 0) throw fail("A saída é maior que o saldo atual do produto.");

    await tx.entities.Product.update(product.id, {
      stock_quantity: next,
      track_stock: true,
    });

    return { ok: true, stock: next };
    });
  });
