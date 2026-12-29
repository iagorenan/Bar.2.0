import https from "node:https";

const API_URLS = { sandbox: "https://pix-h.api.efipay.com.br", production: "https://pix.api.efipay.com.br" };
const fail = (message, status = 502) => Object.assign(new Error(message), { status });

const requestJson = (url, options, body, certificate, certificatePassword) => new Promise((resolve, reject) => {
  const request = https.request(url, { ...options, pfx: certificate, passphrase: certificatePassword, headers: { "content-type": "application/json", ...(options.headers || {}) } }, (response) => {
    let data = "";
    response.on("data", (chunk) => { data += chunk; });
    response.on("end", () => {
      let parsed;
      try { parsed = data ? JSON.parse(data) : {}; } catch { return reject(fail("Resposta inválida da Efí.")); }
      if (response.statusCode < 200 || response.statusCode >= 300) return reject(fail(parsed.message || "Efí recusou a solicitação.", response.statusCode));
      resolve(parsed);
    });
  });
    request.on("error", (error) => {
      if (["ENOTFOUND", "EAI_AGAIN"].includes(error.code)) {
        return reject(fail(`Não foi possível resolver o endereço da API Pix Efí (${new URL(url).hostname}). Verifique a configuração de DNS e a conexão de saída do servidor.`, 503));
      }
      if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT"].includes(error.code)) {
        return reject(fail(`Não foi possível estabelecer conexão com a API Pix Efí (${new URL(url).hostname}).`, 503));
      }
      reject(error);
    });
  request.setTimeout(15000, () => request.destroy(fail("Tempo limite ao conectar à Efí.", 504)));
    if (body != null) request.write(JSON.stringify(body));
  request.end();
});

export function createEfiClient({ environment, clientId, clientSecret, certificate, certificatePassword }) {
  if (!API_URLS[environment] || !clientId || !clientSecret) throw fail("Integração Efí não configurada.", 503);
  if (!Buffer.isBuffer(certificate) || !certificate.length || !certificatePassword) throw fail("Certificado Pix e senha não configurados no servidor. Configure EFI_PIX_CERT_PATH e EFI_PIX_CERT_PASSWORD.", 503);
  let token;
  let tokenExpiresAt = 0;
  return {
    async authenticate() {
      if (token && tokenExpiresAt > Date.now() + 30000) return token;
      const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const result = await requestJson(`${API_URLS[environment]}/oauth/token`, { method: "POST", headers: { authorization: `Basic ${auth}` } }, { grant_type: "client_credentials" }, certificate, certificatePassword);
      token = result.access_token;
      tokenExpiresAt = Date.now() + Number(result.expires_in || 300) * 1000;
      return token;
    },
    async createCharge({ txid, amountCents, description, customer }) {
      const accessToken = await this.authenticate();
      return requestJson(`${API_URLS[environment]}/v2/cob/${encodeURIComponent(txid)}`, { method: "PUT", headers: { authorization: `Bearer ${accessToken}` } }, { calendario: { expiracao: 86400 }, valor: { original: (amountCents / 100).toFixed(2) }, chave: customer?.pixKey, solicitacaoPagador: description }, certificate, certificatePassword);
    },
    async getCharge(txid) {
      const accessToken = await this.authenticate();
      return requestJson(`${API_URLS[environment]}/v2/cob/${encodeURIComponent(txid)}`, { method: "GET", headers: { authorization: `Bearer ${accessToken}` } }, null, certificate, certificatePassword);
    },
  };
}
