import https from "node:https";
import { access, readFile } from "node:fs/promises";
import path from "node:path";

const API_URLS = { sandbox: "https://pix-h.api.efipay.com.br", production: "https://pix.api.efipay.com.br" };
const fail = (message, status = 502) => Object.assign(new Error(message), { status });
const certificatePath = () => process.env.EFI_PIX_CERT_PATH ? path.resolve(process.env.EFI_PIX_CERT_PATH) : null;

export async function loadEfiPixCertificate() {
  const configuredPath = certificatePath();
  if (!configuredPath) throw Object.assign(new Error("Configure EFI_PIX_CERT_PATH com o caminho do certificado Pix."), { status: 503 });
  try { return await readFile(configuredPath); }
  catch { throw fail("Certificado Pix não encontrado no servidor. Configure EFI_PIX_CERT_PATH.", 503); }
}

export async function hasEfiPixCertificate() {
  const configuredPath = certificatePath();
  if (!configuredPath) return false;
  try { await access(configuredPath); return true; } catch { return false; }
}

function requestJson(url, options, body, certificate, certificatePassword) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, { ...options, pfx: certificate, passphrase: certificatePassword, headers: { "content-type": "application/json", ...(options.headers || {}) } }, (response) => {
      let data = "";
      response.on("data", (chunk) => { data += chunk; });
      response.on("end", () => {
        let parsed;
        try { parsed = data ? JSON.parse(data) : {}; } catch { return reject(fail("Resposta inválida da API Pix Efí.")); }
        if (response.statusCode < 200 || response.statusCode >= 300) return reject(fail(parsed.mensagem || parsed.message || parsed.detail || "A Efí recusou o envio Pix.", response.statusCode));
        resolve(parsed);
      });
    });
    request.on("error", reject);
    request.setTimeout(20000, () => request.destroy(fail("Tempo limite na API Pix Efí.", 504)));
    if (body) request.write(JSON.stringify(body));
    request.end();
  });
}

export function createEfiPixTransferClient({ environment, clientId, clientSecret, certificate, certificatePassword }) {
  const baseUrl = API_URLS[environment];
  if (!baseUrl || !clientId || !clientSecret || !Buffer.isBuffer(certificate) || !certificate.length || !certificatePassword) throw fail("Credenciais e certificado da API Pix Efí não configurados.", 503);
  let token;
  let expiresAt = 0;
  return {
    async authenticate() {
      if (token && expiresAt > Date.now() + 30000) return token;
      const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const auth = await requestJson(`${baseUrl}/oauth/token`, { method: "POST", headers: { authorization: `Basic ${basic}` } }, { grant_type: "client_credentials" }, certificate, certificatePassword);
      if (!auth.access_token) throw fail("A Efí não retornou um token Pix.");
      token = auth.access_token;
      expiresAt = Date.now() + Number(auth.expires_in || 300) * 1000;
      return token;
    },
    async sendPix({ idEnvio, amountCents, payerKey, receiverKey, receiverDocument, description }) {
      if (!/^[a-zA-Z0-9]{1,35}$/.test(idEnvio) || !Number.isInteger(amountCents) || amountCents <= 0 || !payerKey || !receiverKey) throw fail("Dados do repasse Pix inválidos.", 400);
      const accessToken = await this.authenticate();
      const digits = String(receiverDocument || "").replace(/\D/g, "");
      return requestJson(`${baseUrl}/v3/gn/pix/${encodeURIComponent(idEnvio)}`, { method: "PUT", headers: { authorization: `Bearer ${accessToken}` } }, {
        valor: (amountCents / 100).toFixed(2),
        pagador: { chave: payerKey, infoPagador: String(description || "Repasse MesaOS").slice(0, 140) },
        favorecido: { chave: receiverKey, ...(digits.length === 11 ? { cpf: digits } : digits.length === 14 ? { cnpj: digits } : {}) },
      }, certificate, certificatePassword);
    },
    async getSentPix(idEnvio) {
      const accessToken = await this.authenticate();
      return requestJson(`${baseUrl}/v2/gn/pix/enviados/id-envio/${encodeURIComponent(idEnvio)}`, { method: "GET", headers: { authorization: `Bearer ${accessToken}` } }, null, certificate, certificatePassword);
    },
  };
}
