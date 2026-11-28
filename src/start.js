import { createStart } from "@tanstack/react-start";
import { authMiddleware, databaseRequestMiddleware } from "@/lib/auth-middleware";

export const startInstance = createStart(() => ({
  requestMiddleware: [databaseRequestMiddleware],
  functionMiddleware: [authMiddleware],
}));
