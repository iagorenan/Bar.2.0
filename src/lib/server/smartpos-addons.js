import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { getSmartPosLimit, SMARTPOS_ADDON_KEY, SMARTPOS_ADDON_PRICE_CENTS } from "@/lib/server/entitlements";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

async function accountContext(context) {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user?.organization_id || !user.establishment_id || !["CLIENT_OWNER", "CLIENT_ADMIN"].includes(user.staff_role)) throw fail("Somente o proprietário ou administrador pode contratar máquinas.", 403);
  return { db, user };
}

export const getSmartPosAddonStatus = createServerFn({ method: "POST" }).validator(z.object({}).optional()).middleware([requireUser]).handler(async ({ context }) => {
  const { db, user } = await accountContext(context);
  const limit = await getSmartPosLimit(db, user.organization_id);
  const requests = await db.entities.PlanAddon.filter({ organization_id: user.organization_id, addon_key: SMARTPOS_ADDON_KEY, status: "pending" });
  return { ...limit, pending: requests.reduce((total, item) => total + Number(item.quantity || 0), 0), priceCents: SMARTPOS_ADDON_PRICE_CENTS };
});

export const requestSmartPosAddons = createServerFn({ method: "POST" }).validator(z.object({ quantity: z.number().int().min(1).max(100) })).middleware([requireUser]).handler(async ({ data, context }) => {
  const { db, user } = await accountContext(context);
  const existing = await db.entities.PlanAddon.filter({ organization_id: user.organization_id, addon_key: SMARTPOS_ADDON_KEY, status: "pending" });
  const pending = existing.reduce((total, item) => total + Number(item.quantity || 0), 0);
  if (pending + data.quantity > 100) throw fail("Quantidade de máquinas solicitada excede o limite permitido.", 400);
  const id = crypto.randomUUID();
  await db.entities.PlanAddon.create({ id, organization_id: user.organization_id, addon_key: SMARTPOS_ADDON_KEY, name: "Smart POS ConnectTEF", quantity: data.quantity, unit_price_cents: SMARTPOS_ADDON_PRICE_CENTS, total_price_cents: data.quantity * SMARTPOS_ADDON_PRICE_CENTS, status: "pending", requested_by: user.id, requested_at: new Date().toISOString() });
  await db.entities.PlatformAuditLog.create({ organization_id: user.organization_id, establishment_id: user.establishment_id, actor_id: user.id, actor_email: user.email, action: "SMARTPOS_ADDON_REQUESTED", resource_type: "PlanAddon", resource_id: id, metadata: JSON.stringify({ quantity: data.quantity, unitPriceCents: SMARTPOS_ADDON_PRICE_CENTS }) });
  return { id, status: "pending", totalPriceCents: data.quantity * SMARTPOS_ADDON_PRICE_CENTS };
});
