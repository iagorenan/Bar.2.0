import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const apiKey = () => process.env.RESEND_API_KEY || "";

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character]));

export async function sendWelcomeEmail({ to, name }) {
  const safeName = escapeHtml(name) || "cliente";
  const baseUrl = process.env.PUBLIC_APP_URL || "";
  const accessUrl = baseUrl ? `${baseUrl.replace(/\/$/, "")}/login` : "/login";
  return sendResendEmail({
    to,
    subject: "Bem-vindo ao MesaOS",
    html: `<h1>Bem-vindo ao MesaOS, ${safeName}!</h1><p>Sua conta foi criada com sucesso.</p><p>Acesse o sistema para começar a configurar sua operação:</p><p><a href="${escapeHtml(accessUrl)}">Acessar o MesaOS</a></p><p>Por segurança, nunca compartilhe sua senha.</p>`,
    text: `Bem-vindo ao MesaOS, ${name || "cliente"}! Sua conta foi criada com sucesso. Acesse: ${accessUrl}. Por segurança, nunca compartilhe sua senha.`,
    tags: ["welcome"],
  });
}

export async function sendResendEmail({ to, subject, html, text, tags = [] }) {
  if (!apiKey()) throw fail("O envio de e-mail ainda não foi configurado no servidor.", 503);
  const configuredFrom = process.env.RESEND_FROM_EMAIL?.trim();
  const from = configuredFrom || (process.env.NODE_ENV === "production" ? "" : "MesaOS <onboarding@resend.dev>");
  if (!from) throw fail("Configure um remetente verificado em RESEND_FROM_EMAIL.", 503);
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
