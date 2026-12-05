import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createSaaSInvoice } from "@/lib/server/saas-invoice";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export const createHomologationCharge = createServerFn({ method: "POST" })
  .validator(z.object({ organizationId: z.string().min(1), subscriptionId: z.string().min(1), planId: z.string().min(1), amountCents: z.number().int().positive() }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    const actor = await context.getDatabase().entities.User.get(context.user.id);
    if (!actor || actor.role !== "admin") throw fail("Acesso exclusivo ao Portal Central.", 403);
    if ((process.env.EFI_ENVIRONMENT || "sandbox") !== "sandbox") throw fail("Cobranças de homologação exigem EFI_ENVIRONMENT=sandbox.", 409);
    return createSaaSInvoice({ ...data, description: "Cobrança de teste MesaOS — homologação Efí" });
  });
