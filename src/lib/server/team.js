import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { withTransaction } from "@/lib/db.server";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

/**
 * A lista de usuários é restrita ao serviço: o dono do restaurante não é admin da
 * plataforma e só enxerga a própria organização.
 */
export const listStaff = createServerFn({ method: "POST" })
  .validator(z.object({}).optional())
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const service = context.getDatabase();
    const me = await service.entities.User.get(context.user.id);
    if (!me?.organization_id) return [];
    await requireTenantAccess(service, me, "team");

    const users = await service.entities.User.filter({ organization_id: me.organization_id });
    return users
      .map((user) => ({
        id: user.id,
        email: user.email,
        full_name: user.full_name || "",
        staff_role: user.staff_role || "",
        created_date: user.created_date,
      }));
  });

export const updateStaffRole = createServerFn({ method: "POST" })
  .validator(
    z.object({
      userId: z.string().max(64),
      staffRole: z.enum(["CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN"]),
    }),
  )
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await service.entities.User.get(context.user.id);
    if (!me?.organization_id) throw fail("Conta sem organizacao vinculada.", 403);
    await requireTenantAccess(service, me, "team");
    if (!["CLIENT_OWNER", "CLIENT_ADMIN"].includes(me.staff_role || "")) throw fail("Somente o proprietario ou administrador pode alterar funcoes.", 403);
    return withTransaction(async (tx) => {
      const target = await tx.entities.User.get(data.userId);
      if (target.organization_id !== me.organization_id) throw fail("Usuario de outra organizacao.", 403);
      if (target.role === "admin" || target.staff_role === "CLIENT_OWNER") throw fail("A funcao desta conta nao pode ser alterada.", 403);
      if (data.staffRole === "CLIENT_ADMIN" && me.staff_role !== "CLIENT_OWNER" && me.role !== "admin") throw fail("Somente o proprietario pode conceder acesso de administrador.", 403);
      await tx.entities.User.update(data.userId, { staff_role: data.staffRole });
      return { ok: true };
    });
  });