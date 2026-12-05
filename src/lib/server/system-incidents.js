import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const schema = z.object({ source: z.string().max(80), message: z.string().min(1).max(500), path: z.string().max(240).optional(), severity: z.enum(["error", "failure"]).default("error") });
const sanitize = (value) => String(value || "").replace(/(token|password|secret|authorization)=([^&\s]+)/gi, "$1=[redigido]").slice(0, 500);

export const reportSystemIncident = createServerFn({ method: "POST" }).validator(schema).middleware([requireUser]).handler(async ({ data, context }) => {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (!user) return { ok: false };
  return db.entities.SystemIncident.create({ id: crypto.randomUUID(), organization_id: user.organization_id || "", establishment_id: user.establishment_id || "", user_id: user.id, source: data.source, severity: data.severity, message: sanitize(data.message), path: data.path || "", created_at: new Date().toISOString() });
});

export const listSystemIncidents = createServerFn({ method: "POST" }).validator(z.object({ scope: z.enum(["organization", "platform"]) })).middleware([requireUser]).handler(async ({ data, context }) => {
  const db = context.getDatabase();
  const user = await db.entities.User.get(context.user.id);
  if (data.scope === "platform") {
    if (user?.role !== "admin") throw Object.assign(new Error("Acesso exclusivo ao Portal Central."), { status: 403 });
    return db.entities.SystemIncident.filter({}, { sort: "-created_date", limit: 300 });
  }
  if (!user?.organization_id) return [];
  return db.entities.SystemIncident.filter({ organization_id: user.organization_id }, { sort: "-created_date", limit: 200 });
});
