import { createFileRoute } from "@tanstack/react-router";
import { sendResendEmail } from "@/lib/server/resend";

const json = (body, status = 200) => Response.json(body, { status });

async function handle({ request, params }) {
  if (params.action !== "webhook" || request.method !== "POST") return json({ error: "Ação inválida." }, 404);
  const body = await request.json().catch(() => null);
  if (!body?.type || !body?.data) return json({ error: "Evento Resend inválido." }, 400);
  return json({ ok: true, received: true });
}

export const Route = createFileRoute("/api/resend/$action")({ server: { handlers: { POST: handle } } });
