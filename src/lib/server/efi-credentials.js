import crypto from "node:crypto";

const encryptionKey = () => {
  const value = process.env.EFI_CREDENTIALS_ENCRYPTION_KEY || "";
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw Object.assign(new Error("Configure EFI_CREDENTIALS_ENCRYPTION_KEY com 32 bytes em Base64."), { status: 503 });
  return key;
};

export function encryptEfiCredential(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(":");
}

export function decryptEfiCredential(value) {
  const [version, ivValue, tagValue, encryptedValue] = String(value || "").split(":");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw Object.assign(new Error("As credenciais Efí salvas são antigas ou inválidas. Salve-as novamente."), { status: 503 });
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64")), decipher.final()]).toString("utf8");
}

export async function getEfiCredentials(service) {
  const config = (await service.entities.EfiIntegrationConfig.filter({ scope: "saas" }, { limit: 1 }))[0];
  if (config) {
    if (!config.enabled) throw Object.assign(new Error("A integração Efí está desativada no Portal Central."), { status: 503 });
    return {
      environment: config.environment || "sandbox",
      clientId: decryptEfiCredential(config.client_id_ciphertext),
      clientSecret: decryptEfiCredential(config.client_secret_ciphertext),
    };
  }
  if (process.env.EFI_CLIENT_ID && process.env.EFI_CLIENT_SECRET) {
    return { environment: process.env.EFI_ENVIRONMENT || "sandbox", clientId: process.env.EFI_CLIENT_ID, clientSecret: process.env.EFI_CLIENT_SECRET };
  }
  throw Object.assign(new Error("Configure as credenciais Efí no Portal Central ou no ambiente do servidor."), { status: 503 });
}
