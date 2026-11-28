const normalizeText = (value, max) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 .-]/g, "").trim().slice(0, max);

function crc16Ccitt(value) {
  let crc = 0xffff;
  for (const byte of Buffer.from(value, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const field = (id, value) => {
  const text = String(value);
  return `${id}${String(text.length).padStart(2, "0")}${text}`;
};

export function validatePixKey(key) {
  const value = String(key || "").trim();
  if (!value || value.length > 77) throw Object.assign(new Error("Configure uma chave Pix válida nas configurações do estabelecimento."), { status: 409 });
  return value;
}

export function createPixPayload({ key, amountCents, merchantName, merchantCity, txid }) {
  const pixKey = validatePixKey(key);
  const amount = Number(amountCents);
  if (!Number.isSafeInteger(amount) || amount < 1) throw Object.assign(new Error("O valor do Pix deve ser maior que zero."), { status: 400 });
  const name = normalizeText(merchantName, 25) || "MESAOS";
  const city = normalizeText(merchantCity, 15) || "SAO PAULO";
  const reference = normalizeText(txid, 25).replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const merchantAccount = field("00", "BR.GOV.BCB.PIX") + field("01", pixKey);
  const additional = field("05", reference);
  const body = field("00", "01") + field("26", merchantAccount) + field("52", "0000") + field("53", "986") + field("54", (amount / 100).toFixed(2)) + field("58", "BR") + field("59", name) + field("60", city) + field("62", additional);
  return `${body}6304${crc16Ccitt(`${body}6304`)}`;
}
