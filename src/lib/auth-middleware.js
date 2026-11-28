import { createMiddleware } from "@tanstack/react-start";
import { getRequest, setResponseStatus } from "@tanstack/react-start/server";
import { createEntityClient, findUserFromRequest } from "@/lib/db.server";

export const databaseRequestMiddleware = createMiddleware({ type: "request" }).server(({ next, request }) =>
  next({ context: { getDatabase: () => createEntityClient({ user: null, serviceRole: true }), request } }),
);

export const authMiddleware = createMiddleware({ type: "function" }).server(({ next }) => {
  const request = getRequest();
  return next({ context: { getDatabase: () => createEntityClient({ user: null, serviceRole: true }), request } });
});

export const requireUser = createMiddleware({ type: "function" }).server(async ({ next, context }) => {
  const user = await findUserFromRequest(context.request || getRequest());
  if (!user) {
    setResponseStatus(401);
    throw Object.assign(new Error("Entre na sua conta para continuar."), { status: 401, code: "UNAUTHORIZED" });
  }
  return next({ context: { user } });
});

export const requireUserRoute = createMiddleware({ type: "request" }).server(async ({ next, context }) => {
  const user = await findUserFromRequest(context.request || getRequest());
  if (!user) return Response.json({ error: "Entre na sua conta para continuar." }, { status: 401 });
  return next({ context: { user } });
});
