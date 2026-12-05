import crypto from "node:crypto";
import { getSmartPosLimit } from "@/lib/server/entitlements";
import { fail } from "@/lib/server/fail";

export async function registerSmartPosTerminal(db, organizationId, establishmentId, smartposId, serialNumber = "") {
  const externalId = typeof smartposId === "string" ? smartposId.trim() : "";
  if (!externalId || externalId.length > 120) throw fail("Identificador Smart POS invalido.", 400);
  await db.entities.Organization.get(organizationId);
  const establishment = await db.entities.Establishment.get(establishmentId);
  if (!establishment || establishment.organization_id !== organizationId) throw fail("Estabelecimento fora da organizacao.", 403);
  const id = crypto.createHash("sha256").update(`connecttef:${externalId}`).digest("hex");
  const existing = await db.entities.SmartPosTerminal.get(id).catch(() => null);
  if (existing) {
    if (existing.organization_id !== organizationId || existing.establishment_id !== establishmentId) throw fail("Este terminal ja esta vinculado a outra organizacao ou estabelecimento.", 409);
    if (existing.status !== "active") {
      const current = await db.entities.SmartPosTerminal.filter({ organization_id: organizationId, status: "active" });
  const smartPosLimit = await getSmartPosLimit(db, organizationId);
  if (current.length + 1 > smartPosLimit.total) {
    throw fail(`Limite de Smart POS atingido. O plano inclui ${smartPosLimit.included} máquina(s); máquinas adicionais custam R$ 30,00 por unidade.`, 409);
  }
    }
    return db.entities.SmartPosTerminal.update(id, { status: "active", serial_number: String(typeof serialNumber === "string" && serialNumber ? serialNumber : existing.serial_number || "").slice(0, 120), last_seen_at: new Date().toISOString() });
  }
  const current = await db.entities.SmartPosTerminal.filter({ organization_id: organizationId, status: "active" });
  const smartPosLimit = await getSmartPosLimit(db, organizationId);
  if (current.length + 1 > smartPosLimit.total) {
    throw fail(`Limite de Smart POS atingido. O plano inclui ${smartPosLimit.included} máquina(s); máquinas adicionais custam R$ 30,00 por unidade.`, 409);
  }
  return db.entities.SmartPosTerminal.create({ id, organization_id: organizationId, establishment_id: establishmentId, provider_key: "connecttef", external_id: externalId, serial_number: String(typeof serialNumber === "string" ? serialNumber : "").slice(0, 120), status: "active", registered_at: new Date().toISOString(), last_seen_at: new Date().toISOString() });
}
