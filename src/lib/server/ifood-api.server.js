import crypto from "node:crypto";
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://merchant-api.ifood.com.br";
const tokenCache = new Map();
const credentialsFor = (credentials) => credentials?.clientId && credentials?.clientSecret
  ? { clientId: String(credentials.clientId), clientSecret: String(credentials.clientSecret) }
  : { clientId: process.env.IFOOD_CLIENT_ID || "", clientSecret: process.env.IFOOD_CLIENT_SECRET || "" };
const cacheKeyFor = (credentials) => crypto.createHash("sha256").update(`${credentials.clientId}\0${credentials.clientSecret}`).digest("hex");

export const ifoodIsConfigured = (credentials) => {
  const resolved = credentialsFor(credentials);
  return Boolean(resolved.clientId && resolved.clientSecret);
};

export async function getIfoodToken(credentials, force = false) {
  const resolved = credentialsFor(credentials);
  if (!resolved.clientId || !resolved.clientSecret) throw Object.assign(new Error("Configure as credenciais do aplicativo iFood deste estabelecimento."), { status: 503 });
  const key = cacheKeyFor(resolved);
  const cached = tokenCache.get(key);
  if (!force && cached?.token && Date.now() < cached.expiresAt - 60000) return cached.token;

  const form = new URLSearchParams({ grantType: "client_credentials", clientId: resolved.clientId, clientSecret: resolved.clientSecret });
  const response = await fetch(`${API}/authentication/v1.0/oauth/token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.accessToken) throw Object.assign(new Error(response.status === 401 ? "As credenciais do aplicativo iFood foram recusadas." : "Não foi possível autenticar no iFood."), { status: response.status === 401 ? 401 : 502 });
  tokenCache.set(key, { token: result.accessToken, expiresAt: Date.now() + Math.max(60, Number(result.expiresIn || 21600)) * 1000 });
  return result.accessToken;
}

export async function ifoodRequest(path, options = {}, credentials) {
  const send = async (token) => fetch(`${API}${path}`, {
    ...options,
    headers: { accept: "application/json", authorization: `Bearer ${token}`, ...options.headers },
    signal: options.signal || AbortSignal.timeout(15000),
  });
  let response = await send(await getIfoodToken(credentials));
  if (response.status === 401) response = await send(await getIfoodToken(credentials, true));
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status === 403
      ? "O aplicativo iFood deste estabelecimento ainda não tem acesso a essa loja ou módulo."
      : response.status === 401
        ? "A autenticação iFood expirou. Tente novamente."
        : `O iFood respondeu com status ${response.status}.`;
    throw Object.assign(new Error(message), { status: response.status === 401 ? 401 : response.status === 403 ? 403 : 502 });
  }
  return body;
}

export async function listIfoodMerchants(credentials) {
  const rows = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await ifoodRequest(`/merchant/v1.0/merchants?page=${page}&size=100`, {}, credentials);
    const batch = Array.isArray(result) ? result : result?.merchants || result?.items || [];
    rows.push(...batch);
    if (batch.length < 100) break;
  }
  return rows.map((merchant) => ({
    id: String(merchant.id || merchant.merchantId || ""),
    name: String(merchant.name || merchant.tradeName || merchant.corporateName || "Loja iFood"),
    corporateName: String(merchant.corporateName || ""),
  })).filter((merchant) => merchant.id);
}

export function verifyIfoodSignature(rawBody, signature, clientSecret = process.env.IFOOD_CLIENT_SECRET) {
  if (!clientSecret || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", clientSecret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
