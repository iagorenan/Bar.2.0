import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://merchant-api.ifood.com.br";
let cachedToken = null;
let tokenExpiresAt = 0;

export const ifoodIsConfigured = () => Boolean(process.env.IFOOD_CLIENT_ID && process.env.IFOOD_CLIENT_SECRET);

export async function getIfoodToken(force = false) {
  if (!ifoodIsConfigured()) throw Object.assign(new Error("Credenciais iFood não configuradas no servidor."), { status: 503 });
  if (!force && cachedToken && Date.now() < tokenExpiresAt - 60000) return cachedToken;

  const form = new URLSearchParams({
    grantType: "client_credentials",
    clientId: process.env.IFOOD_CLIENT_ID,
    clientSecret: process.env.IFOOD_CLIENT_SECRET,
  });
  const response = await fetch(`${API}/authentication/v1.0/oauth/token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.accessToken) {
    throw Object.assign(new Error(response.status === 401 ? "As credenciais do aplicativo iFood foram recusadas." : "Não foi possível autenticar no iFood."), { status: response.status === 401 ? 401 : 502 });
  }
  cachedToken = result.accessToken;
  tokenExpiresAt = Date.now() + Math.max(60, Number(result.expiresIn || 21600)) * 1000;
  return cachedToken;
}

export async function ifoodRequest(path, options = {}) {
  const send = async (token) => fetch(`${API}${path}`, {
    ...options,
    headers: { accept: "application/json", authorization: `Bearer ${token}`, ...options.headers },
    signal: options.signal || AbortSignal.timeout(15000),
  });
  let response = await send(await getIfoodToken());
  if (response.status === 401 || response.status === 403) response = await send(await getIfoodToken(true));
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status === 403
      ? "O aplicativo MesaOS ainda não tem acesso a essa loja ou módulo no Portal iFood."
      : response.status === 401
        ? "A autenticação iFood expirou. Tente novamente."
        : `O iFood respondeu com status ${response.status}.`;
    throw Object.assign(new Error(message), { status: response.status === 401 ? 401 : response.status === 403 ? 403 : 502 });
  }
  return body;
}

export async function listIfoodMerchants() {
  const rows = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await ifoodRequest(`/merchant/v1.0/merchants?page=${page}&size=100`);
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

export function verifyIfoodSignature(rawBody, signature) {
  const secret = process.env.IFOOD_CLIENT_SECRET;
  if (!secret || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
