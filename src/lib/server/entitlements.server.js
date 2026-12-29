import { fail } from "@/lib/server/fail";
import { withTransaction } from "@/lib/db.server";
import { getSmartPosLimit } from "@/lib/server/entitlements";

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["ACTIVE", "TRIALING"]);

function isFuture(value) {
  if (!value) return true;
  const time = Date.parse(value);
  return Number.isFinite(time) && time > Date.now();
}

async function countCurrent(db, organizationId, limitName) {
  if (limitName === "establishment_limit") return (await db.entities.Establishment.filter({ organization_id: organizationId })).length;
  if (limitName === "user_limit") return (await db.entities.User.filter({ organization_id: organizationId })).length;
  if (limitName === "device_limit") return (await getSmartPosLimit(db, organizationId)).total;
  throw fail("Limite do plano desconhecido.", 400);
}

export async function assertTenantLimitInTransaction(tx, connection, organizationId, limitName, quantity = 1) {
  await connection.query("SELECT id FROM mesa_records WHERE entity_type = 'Organization' AND id = ? FOR UPDATE", [organizationId]);
  const subscriptions = await tx.entities.Subscription.filter({ organization_id: organizationId }, { limit: 1 });
  const subscription = subscriptions[0];
  if (!subscription || !ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status) || !isFuture(subscription.current_period_end)) throw fail("Assinatura não está ativa ou período expirou.", 403);
  const plan = await tx.entities.Plan.get(subscription.plan_id).catch(() => null);
  if (!plan) throw fail("Plano não encontrado.", 404);
  const limit = Number(plan[limitName] ?? 0);
  const currentCount = await countCurrent(tx, organizationId, limitName);
  if (!Number.isFinite(limit) || limit < 0 || currentCount + quantity > limit) throw fail(`O limite do plano (${limit}) seria excedido. Atual: ${currentCount}, Solicitado: ${quantity}.`, 409);
  return limit;
}

export async function assertTenantLimitConcurrent(db, organizationId, limitName, attemptedCount) {
  return withTransaction(async (tx, connection) => assertTenantLimitInTransaction(tx, connection, organizationId, limitName, attemptedCount));
}

export async function checkAndReserveLimit(db, organizationId, limitName, quantity = 1) {
  return withTransaction(async (tx, connection) => {
    const limit = await assertTenantLimitInTransaction(tx, connection, organizationId, limitName, quantity);
    const currentCount = await countCurrent(tx, organizationId, limitName);
    return { limit, currentCount, newCount: currentCount + quantity, allowed: true };
  });
}
