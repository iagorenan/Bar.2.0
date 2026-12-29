import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createEntityClient, createSession, findUserByEmail, findUserById, findUserFromRequest, getPool, hashPassword, stripPassword, verifyPassword } from "@/lib/db.server";
import { sendResendEmail, sendWelcomeEmail } from "@/lib/server/resend";

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers });
const cookie = (token, expires) => {
  const secure = process.env.COOKIE_SECURE === "true" || (process.env.COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production");
  return `mesaos_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires.toUTCString()}${secure ? "; Secure" : ""}`;
};
const client = () => createEntityClient();
const stamp = (value = new Date()) => value.toISOString().slice(0, 23).replace("T", " ");
const base32Decode = (value) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = String(value || "").toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "");
  let bits = "";
  for (const char of cleaned) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
};
const verifyTotp = (secret, token, window = 1) => {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 30000);
  for (let offset = -window; offset <= window; offset += 1) {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64BE(BigInt(counter + offset));
    const digest = crypto.createHmac("sha1", key).update(buffer).digest();
    const start = digest[digest.length - 1] & 0xf;
    const code = (digest.readUInt32BE(start) & 0x7fffffff) % 1000000;
    if (code.toString().padStart(6, "0") === token) return true;
  }
  return false;
};


async function readLimitedBody(request, maxBytes) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size);
  } finally { reader.releaseLock(); }
}

const authRateKey = (action, email) => crypto.createHash("sha256").update(`${action}:${email.trim().toLowerCase()}`).digest("hex");
async function consumeAuthAttempt(key, maxAttempts, windowMs, lockMs) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    await connection.query("INSERT IGNORE INTO mesa_auth_rate_limits (bucket_key, attempts, window_started_at, updated_at) VALUES (?, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))", [key]);
    const [rows] = await connection.query("SELECT attempts, window_started_at, blocked_until FROM mesa_auth_rate_limits WHERE bucket_key = ? FOR UPDATE", [key]);
    const now = Date.now();
    const expired = now - new Date(rows[0].window_started_at).getTime() >= windowMs;
    const blocked = !expired && (Number(rows[0].attempts) >= maxAttempts || (rows[0].blocked_until && new Date(rows[0].blocked_until).getTime() > now));
    if (blocked) { await connection.commit(); return false; }
    const attempts = (expired ? 0 : Number(rows[0].attempts)) + 1;
    const windowStart = expired ? new Date(now) : rows[0].window_started_at;
    const blockedUntil = attempts >= maxAttempts ? new Date(now + lockMs) : null;
    await connection.query("UPDATE mesa_auth_rate_limits SET attempts = ?, window_started_at = ?, blocked_until = ?, updated_at = UTC_TIMESTAMP(3) WHERE bucket_key = ?", [attempts, windowStart, blockedUntil, key]);
    await connection.commit();
    if (Math.random() < 0.01) await getPool().query("DELETE FROM mesa_auth_rate_limits WHERE updated_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 DAY)").catch(() => {});
    return true;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally { connection.release(); }
}
async function clearAuthAttempts(key) {
  await getPool().query("DELETE FROM mesa_auth_rate_limits WHERE bucket_key = ?", [key]);
}

async function handle({ request, params }) {
  try {
    const { action } = params;
    const method = request.method;
    const user = await findUserFromRequest(request);
    if (action === "me" && method === "GET") return user ? json(user) : json({ error: "Não autenticado." }, 401);
    if (action === "logout" && method === "POST") {
      const token = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith("mesaos_session="))?.slice("mesaos_session=".length);
      if (token) await getPool().query("DELETE FROM mesa_sessions WHERE token_hash = ?", [crypto.createHash("sha256").update(decodeURIComponent(token)).digest("hex")]);
      return json({ ok: true }, 200, { "Set-Cookie": "mesaos_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" });
    }
    let body = {};
    if (method === "POST") {
      const rawBytes = await readLimitedBody(request, 16384);
      if (!rawBytes) return json({ error: "Requisicao muito grande." }, 413);
      const raw = rawBytes.toString("utf8");
      if (action === "logout" && !raw.trim()) body = {};
      else { try { body = JSON.parse(raw); } catch { return json({ error: "JSON invalido." }, 400); } }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Corpo da requisicao invalido." }, 400);
      const schemas = {
        login: z.object({ email: z.string().email().max(120), password: z.string().min(1).max(200) }).strict(),
        register: z.object({ email: z.string().email().max(120), password: z.string().min(12).max(200), full_name: z.string().trim().max(120).optional() }).strict(),
        "forgot-password": z.object({ email: z.string().email().max(120) }).strict(),
        "reset-password": z.object({ resetToken: z.string().regex(/^[a-f0-9]{64}$/i), newPassword: z.string().min(12).max(200) }).strict(),
        "change-password": z.object({ newPassword: z.string().min(12).max(200) }).strict(),
        "mfa-verify": z.object({ code: z.string().length(6).regex(/^\d+$/) }).strict(),
        logout: z.object({}).strict(),
      };
      const schema = schemas[action];
      if (!schema) return json({ error: "Acao de autenticacao desconhecida." }, 404);
      const parsed = schema.safeParse(body);
      if (!parsed.success) return json({ error: "Dados de autenticacao invalidos." }, 400);
      body = parsed.data;
    }
    if (action === "login" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const rateKey = authRateKey("login", email);
      if (!await consumeAuthAttempt(rateKey, 10, 15 * 60 * 1000, 15 * 60 * 1000)) return json({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429);
      const account = await findUserByEmail(email);
      if (!account || account.status && account.status !== "active" || !await verifyPassword(String(body.password || ""), account.password_hash)) return json({ error: "E-mail ou senha incorretos." }, 401);
      
      if (account.mfa_enabled && account.mfa_secret) {
        await clearAuthAttempts(rateKey);
        const mfaToken = crypto.randomBytes(16).toString("base64url");
        const mfaHash = crypto.createHash("sha256").update(mfaToken).digest("hex");
        const mfaExpiry = new Date(Date.now() + 5 * 60 * 1000);
        await getPool().query("INSERT INTO mesa_mfa_pending (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [mfaHash, account.id, stamp(mfaExpiry)]);
        const secure = process.env.COOKIE_SECURE === "true" || (process.env.COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production");
        return json({ mfa_required: true, mfa_token: mfaToken }, 200, { "Set-Cookie": `mesaos_mfa_pending=${encodeURIComponent(mfaToken)}; Path=/; HttpOnly; SameSite=Lax; Expires=${mfaExpiry.toUTCString()}${secure ? "; Secure" : ""}` });
      }
      
      if (account.must_change_password) {
        await clearAuthAttempts(rateKey);
        const session = await createSession(account.id);
        return json({ user: stripPassword(account), must_change_password: true }, 200, { "Set-Cookie": cookie(session.token, session.expires) });
      }
      
      await clearAuthAttempts(rateKey);
      const session = await createSession(account.id);
      return json({ user: stripPassword(account) }, 200, { "Set-Cookie": cookie(session.token, session.expires) });
    }
    if (action === "register" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12) return json({ error: "Use um e-mail valido e uma senha com pelo menos 12 caracteres." }, 400);
      if (await findUserByEmail(email)) return json({ error: "Este e-mail já possui uma conta." }, 409);
      let account;
      try { account = await client().entities.User.create({ email, full_name: String(body.full_name || ""), role: "user", staff_role: "", organization_id: "", establishment_id: "", password_hash: await hashPassword(password) }); }
      catch (error) { if (error.code === "ER_DUP_ENTRY") return json({ error: "Este e-mail ja possui uma conta." }, 409); throw error; }
      const session = await createSession(account.id);
      sendWelcomeEmail({ to: email, name: body.full_name }).catch((error) => console.error("Falha ao enviar e-mail de boas-vindas:", error.message));
      return json({ user: account }, 201, { "Set-Cookie": cookie(session.token, session.expires) });
    }
    if (action === "forgot-password" && method === "POST") {
      const email = String(body?.email || "").trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Informe um e-mail válido." }, 400);
      const rateKey = authRateKey("forgot-password", email);
      const genericMessage = "Se o e-mail estiver cadastrado, enviaremos um link de redefinicao.";
      if (!await consumeAuthAttempt(rateKey, 3, 60 * 60 * 1000, 60 * 60 * 1000)) return json({ ok: true, message: genericMessage });
      const account = await findUserByEmail(email);
      if (account) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await getPool().query("INSERT INTO mesa_password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [tokenHash, account.id, expiresAt]);
        const configuredBaseUrl = process.env.PUBLIC_APP_URL?.trim();
        const requestOrigin = new URL(request.url).origin;
        const configuredUrl = configuredBaseUrl ? new URL(configuredBaseUrl) : null;
        const configuredHost = configuredUrl?.hostname.toLowerCase();
        const configuredIsLocal = configuredHost === "localhost" || configuredHost === "127.0.0.1" || configuredHost === "::1";
        const baseUrl = configuredUrl && !(process.env.NODE_ENV === "production" && configuredIsLocal) ? configuredUrl.origin : requestOrigin;
        const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;
        await sendResendEmail({ to: email, subject: "Redefinição de senha · MesaOS", html: `<p>Recebemos uma solicitação para redefinir sua senha.</p><p><a href="${resetUrl}">Redefinir senha</a></p><p>O link expira em 30 minutos.</p>`, text: `Redefina sua senha: ${resetUrl}` }).catch(async (error) => {
          console.error("Falha ao enviar e-mail de redefinição pelo Resend:", error.message);
          await getPool().query("DELETE FROM mesa_password_resets WHERE token_hash = ? AND used_at IS NULL", [tokenHash]).catch(() => {});
        });
      }
      return json({ ok: true, message: "Se o e-mail estiver cadastrado, enviaremos um link de redefinição." });
    }
    if (action === "reset-password" && method === "POST") {
      const tokenHash = crypto.createHash("sha256").update(body.resetToken).digest("hex");
      const connection = await getPool().getConnection();
      try {
        await connection.beginTransaction();
        const [rows] = await connection.query("SELECT user_id FROM mesa_password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP(3) LIMIT 1 FOR UPDATE", [tokenHash]);
        if (!rows.length) { await connection.rollback(); return json({ error: "Token invalido ou expirado." }, 400); }
        const passwordHash = await hashPassword(body.newPassword);
        const tx = createEntityClient({ executor: connection });
        const account = await tx.entities.User.get(rows[0].user_id);
        const patch = { password_hash: passwordHash, must_change_password: false };
        if (account.status === "invited" && account.invited_organization_id && account.invited_establishment_id && account.invited_staff_role) {
          Object.assign(patch, {
            organization_id: account.invited_organization_id,
            establishment_id: account.invited_establishment_id,
            staff_role: account.invited_staff_role,
            status: "active",
          });
          delete account.invited_organization_id;
          delete account.invited_establishment_id;
          delete account.invited_staff_role;
          await tx.entities.User.update(account.id, { ...patch, invited_organization_id: null, invited_establishment_id: null, invited_staff_role: null });
        } else {
          await tx.entities.User.update(account.id, patch);
        }
        await connection.query("UPDATE mesa_password_resets SET used_at = UTC_TIMESTAMP(3) WHERE token_hash = ?", [tokenHash]);
        await connection.query("DELETE FROM mesa_sessions WHERE user_id = ?", [rows[0].user_id]);
        await connection.commit();
      } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
      } finally { connection.release(); }
      return json({ ok: true });
    }
    if (action === "change-password" && method === "POST") {
      const account = await findUserFromRequest(request);
      if (!account) return json({ error: "Sessão inválida." }, 401);
      const passwordHash = await hashPassword(body.newPassword);
      await getPool().query("UPDATE mesa_records SET data = JSON_SET(data, '$.password_hash', ?, '$.must_change_password', false, '$.updated_date', ?) WHERE id = ? AND entity_type = 'User'", [passwordHash, stamp(), account.id]);
      return json({ ok: true, user: stripPassword({ ...account, must_change_password: false }) });
    }
    if (action === "mfa-verify" && method === "POST") {
      const mfaToken = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith("mesaos_mfa_pending="))?.slice("mesaos_mfa_pending=".length);
      if (!mfaToken) return json({ error: "Sessão MFA expirada ou inválida." }, 401);
      const mfaHash = crypto.createHash("sha256").update(decodeURIComponent(mfaToken)).digest("hex");
      const [rows] = await getPool().query("SELECT user_id FROM mesa_mfa_pending WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP(3) LIMIT 1", [mfaHash]);
      if (!rows.length) return json({ error: "Token MFA expirado ou inválido." }, 401);
      const account = await findUserById(rows[0].user_id);
      if (!account || !account.mfa_enabled || !account.mfa_secret) return json({ error: "MFA não configurado para esta conta." }, 400);
      const { code } = z.object({ code: z.string().length(6).regex(/^\d+$/) }).parse(body);
      const verified = verifyTotp(account.mfa_secret, code);
      if (!verified) {
        if (account.mfa_backup_codes && account.mfa_backup_codes.includes(code)) {
          const updatedCodes = account.mfa_backup_codes.filter((c) => c !== code);
          await getPool().query("UPDATE mesa_records SET data = JSON_SET(data, '$.mfa_backup_codes', ?) WHERE id = ? AND entity_type = 'User'", [JSON.stringify(updatedCodes), account.id]);
        } else {
          return json({ error: "Código MFA inválido." }, 401);
        }
      }
      await getPool().query("DELETE FROM mesa_mfa_pending WHERE token_hash = ?", [mfaHash]);
      if (account.must_change_password) {
        const session = await createSession(account.id);
        return json({ user: stripPassword(account), must_change_password: true }, 200, { "Set-Cookie": cookie(session.token, session.expires) });
      }
      await clearAuthAttempts(authRateKey("login", account.email));
      const session = await createSession(account.id);
      return json({ user: stripPassword(account) }, 200, { "Set-Cookie": cookie(session.token, session.expires) });
    }
    return json({ error: "Ação de autenticação desconhecida." }, 404);
  } catch (error) {
    return json({ error: error.message || "Falha de autenticação." }, error.status || 500);
  }
}

export const Route = createFileRoute("/api/auth/$action")({ server: { handlers: { GET: handle, POST: handle } } });
