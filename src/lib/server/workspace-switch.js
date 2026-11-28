import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireTenantAccess } from "@/lib/server/entitlements";

export const switchEstablishment = createServerFn({ method: "POST" })
  .validator(z.object({ establishmentId: z.string().min(1).max(64) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const db = context.getDatabase();
    const user = await db.entities.User.get(context.user.id);
    if (!user?.organization_id) throw Object.assign(new Error("Usuário sem organização."), { status: 403 });
    const establishment = await db.entities.Establishment.get(data.establishmentId);
    if (!establishment || establishment.organization_id !== user.organization_id || establishment.status !== "active") throw Object.assign(new Error("Estabelecimento inválido."), { status: 403 });
    await db.entities.User.update(user.id, { establishment_id: establishment.id });
    return { ok: true, establishmentId: establishment.id };
  });
