import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const apiKey = () => process.env.RESEND_API_KEY || "";

export async function sendResendEmail({ to, subject, html, text, tags = [] }) {
  if (!apiKey()) throw fail("O envio de e-mail ainda não foi configurado no servidor.", 503);
  const from = process.env.RESEND_FROM_EMAIL || "MesaOS <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html, text, tags: tags.map((name) => ({ name, value: "mesaos" })) }),
    signal: AbortSignal.timeout(12000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw fail(body?.message || "Não foi possível enviar o e-mail.", response.status >= 500 ? 502 : response.status);
  return body;
}

export const sendTestEmail = createServerFn({ method: "POST" })
  .validator(z.object({ to: z.string().email().max(254) }))
  .middleware([requireUser])
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") throw fail("Apenas o administrador da plataforma pode testar o Resend.", 403);
    const result = await sendResendEmail({ to: data.to, subject: "Teste de e-mail MesaOS", html: "<p>O envio pelo Resend está funcionando.</p>", text: "O envio pelo Resend está funcionando.", tags: ["test"] });
    return { ok: true, id: result.id };
  });
