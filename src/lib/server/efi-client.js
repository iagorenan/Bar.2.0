import https from "node:https";

const API_URLS = { sandbox: "https://apisandbox.gerencianet.com.br", production: "https://api.efipay.com.br" };
const fail = (message, status = 502) => Object.assign(new Error(message), { status });

const requestJson = (url, options, body) => new Promise((resolve, reject) => {
  const request = https.request(url, { ...options, headers: { "content-type": "application/json", ...(options.headers || {}) } }, (response) => {
    let data = "";
    response.on("data", (chunk) => { data += chunk; });
    response.on("end", () => {
      let parsed;
      try { parsed = data ? JSON.parse(data) : {}; } catch { return reject(fail("Resposta inválida da Efí.")); }
      if (response.statusCode < 200 || response.statusCode >= 300) return reject(fail(parsed.message || "Efí recusou a solicitação.", response.statusCode));
      resolve(parsed);
    });
  });
  request.on("error", reject);
  request.setTimeout(15000, () => request.destroy(fail("Tempo limite ao conectar à Efí.", 504)));
  request.write(JSON.stringify(body));
  request.end();
});

export function createEfiClient({ environment, clientId, clientSecret }) {
  if (!API_URLS[environment] || !clientId || !clientSecret) throw fail("Integração Efí não configurada.", 503);
  let token;
  let tokenExpiresAt = 0;
  return {
    async authenticate() {
      if (token && tokenExpiresAt > Date.now() + 30000) return token;
      const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const result = await requestJson(`${API_URLS[environment]}/oauth/token`, { method: "POST", headers: { authorization: `Basic ${auth}` } }, { grant_type: "client_credentials" });
      token = result.access_token;
      tokenExpiresAt = Date.now() + Number(result.expires_in || 300) * 1000;
      return token;
    },
    async createCharge({ txid, amountCents, description, customer }) {
      const accessToken = await this.authenticate();
      return requestJson(`${API_URLS[environment]}/v2/cob`, { method: "POST", headers: { authorization: `Bearer ${accessToken}`, "x-idempotency-key": txid } }, { calendario: { expiracao: 86400 }, valor: { original: (amountCents / 100).toFixed(2) }, chave: customer?.pixKey, solicitacaoPagador: description });
    },
    async getCharge(txid) {
      const accessToken = await this.authenticate();
      return requestJson(`${API_URLS[environment]}/v2/cob/${encodeURIComponent(txid)}`, { method: "GET", headers: { authorization: `Bearer ${accessToken}` } }, {});
    },
  };
}
