import { fail } from "@/lib/server/fail";
import { getPool, withTransaction } from "@/lib/db.server";
import { getSmartPosLimit } from "@/lib/server/entitlements";

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["ACTIVE", "TRIALING"]);

function isFuture(value) {
  if (!value) return true;
  const time = Date.parse(value);
  return Number.isFinite(time) && time > Date.now();
}

async function countCurrent(db, organizationId, limitName) {
  if (limitName === "establishment_limit") {
    const establishments = await db.entities.Establishment.filter({ organization_id: organizationId });
    return establishments.length;
  }
  if (limitName === "user_limit") {
    const users = await db.entities.User.filter({ organization_id: organizationId });
    return users.length;
  }
  if (limitName === "device_limit") {
    const smartpos = await getSmartPosLimit(db, organizationId);
    return smartpos.total;
  }
  return 0;
}

export async function assertTenantLimitConcurrent(db, organizationId, limitName, attemptedCount) {
  return withTransaction(async (tx) => {
    const pool = getPool();
    await pool.query("SELECT 1 FROM mesa_records WHERE entity_type = 'Organization' AND id = ? FOR UPDATE", [organizationId]);
    const subscriptions = await tx.entities.Subscription.filter({ organization_id: organizationId }, { limit: 1 });
    const subscription = subscriptions[0];
    if (!subscription) throw fail("Assinatura não encontrada.", 404);
    if (!ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status) || !isFuture(subscription.current_period_end)) {
      throw fail("Assinatura não está ativa ou período expirou.", 403);
    }
    const plan = await tx.entities.Plan.get(subscription.plan_id).catch(() => null);
    if (!plan) throw fail("Plano não encontrado.", 404);
    const limit = Number(plan[limitName] ?? 0);
    if (!Number.isFinite(limit) || limit < 0) throw fail("Limite do plano inválido.", 403);
    const currentCount = await countCurrent(tx, organizationId, limitName);
    const newCount = currentCount + attemptedCount;
    if (newCount > limit) throw fail(`O limite do plano (${limit}) foi atingido. Atual: ${currentCount}, Tentativa: ${attemptedCount}. Altere o plano para continuar.`, 409);
    return limit;
  });
}

export async function checkAndReserveLimit(db, organizationId, limitName, quantity = 1) {
  return withTransaction(async (tx) => {
    const pool = getPool();
    await pool.query("SELECT 1 FROM mesa_records WHERE entity_type = 'Organization' AND id = ? FOR UPDATE", [organizationId]);
    const subscriptions = await tx.entities.Subscription.filter({ organization_id: organizationId }, { limit: 1 });
    const subscription = subscriptions[0];
    if (!subscription) throw fail("Assinatura não encontrada.", 404);
    if (!ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status) || !isFuture(subscription.current_period_end)) {
      throw fail("Assinatura não está ativa ou período expirou.", 403);
    }
    const plan = await tx.entities.Plan.get(subscription.plan_id).catch(() => null);
    if (!plan) throw fail("Plano não encontrado.", 404);
    const limit = Number(plan[limitName] ?? 0);
    if (!Number.isFinite(limit) || limit < 0) throw fail("Limite do plano inválido.", 403);
    const currentCount = await countCurrent(tx, organizationId, limitName);
    const newCount = currentCount + quantity;
    if (newCount > limit) throw fail(`O limite do plano (${limit}) seria excedido. Atual: ${currentCount}, Solicitado: ${quantity}.`, 409);
    return { limit, currentCount, newCount, allowed: true };
  });
}
