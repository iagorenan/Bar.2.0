import crypto from "node:crypto";

const encryptionKey = () => {
  const key = Buffer.from(process.env.IFOOD_CREDENTIALS_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) throw Object.assign(new Error("Configure IFOOD_CREDENTIALS_ENCRYPTION_KEY com 32 bytes em Base64."), { status: 503 });
  return key;
};

export const ifoodCredentialStorageReady = () => Buffer.from(process.env.IFOOD_CREDENTIALS_ENCRYPTION_KEY || "", "base64").length === 32;

export function encryptIfoodCredential(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(":");
}

export function decryptIfoodCredential(value) {
  const [version, ivValue, tagValue, encryptedValue] = String(value || "").split(":");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw Object.assign(new Error("As credenciais iFood salvas são inválidas. Informe-as novamente."), { status: 503 });
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64")), decipher.final()]).toString("utf8");
}

export function getIfoodCredentials(integration) {
  if (!integration?.client_id_ciphertext || !integration?.client_secret_ciphertext) {
    throw Object.assign(new Error("Informe as credenciais do aplicativo iFood deste estabelecimento."), { status: 503 });
  }
  return {
    clientId: decryptIfoodCredential(integration.client_id_ciphertext),
    clientSecret: decryptIfoodCredential(integration.client_secret_ciphertext),
  };
}
