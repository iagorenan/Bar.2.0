import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { getEffectivePermissions } from "@/lib/server/authorization";

export const getCurrentAuthorization = createServerFn({ method: "POST" })
  .validator((value) => value || {})
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDatabase();
    const result = await getEffectivePermissions(db, context.user.id);
    return { permissions: [...result.permissions] };
  });
