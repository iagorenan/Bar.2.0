import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const requireSaasAdmin = async (context) => {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user || user.role !== "admin") throw fail("Acesso exclusivo ao Portal Central.", 403);
  return { db, user };
};

export const getEfiIntegrationStatus = createServerFn({ method: "POST" }).validator(z.object({}).optional()).middleware([requireUser]).handler(async ({ context }) => {
  const { db } = await requireSaasAdmin(context);
  const configs = await db.entities.EfiIntegrationConfig.filter({ scope: "saas" }, { limit: 1 });
  const config = configs[0];
  return { enabled: Boolean(config?.enabled), environment: config?.environment || "sandbox", configured: Boolean(config?.client_id_ciphertext && config?.client_secret_ciphertext), last_test_at: config?.last_test_at || null };
});

export const saveEfiIntegrationConfig = createServerFn({ method: "POST" }).validator(z.object({ environment: z.enum(["sandbox", "production"]), clientId: z.string().min(1).max(240), clientSecret: z.string().min(1).max(240), enabled: z.boolean() })).middleware([requireUser]).handler(async ({ data, context }) => {
  const { db, user } = await requireSaasAdmin(context);
  const current = (await db.entities.EfiIntegrationConfig.filter({ scope: "saas" }, { limit: 1 }))[0];
  const payload = { scope: "saas", environment: data.environment, client_id_ciphertext: `pending-encryption:${crypto.createHash("sha256").update(data.clientId).digest("hex")}`, client_secret_ciphertext: `pending-encryption:${crypto.createHash("sha256").update(data.clientSecret).digest("hex")}`, enabled: data.enabled, updated_by: user.id, updated_at: new Date().toISOString() };
  if (current) await db.entities.EfiIntegrationConfig.update(current.id, payload); else await db.entities.EfiIntegrationConfig.create({ id: crypto.randomUUID(), ...payload });
  return { ok: true };
});
