import "dotenv/config";
import crypto from "node:crypto";
import { getPool, ensureSchema, hashPassword, createSession, findUserByEmail, verifyPassword } from "../src/lib/db.server.js";

const run = async () => {
  await ensureSchema();
  const email = String(process.env.MESAOS_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.MESAOS_ADMIN_PASSWORD || "");
  if (!email || !password) {
    console.error("MESAOS_ADMIN_EMAIL e MESAOS_ADMIN_PASSWORD devem estar configurados.");
    process.exit(1);
  }
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12) {
    throw new Error("A conta admin inicial requer e-mail válido e senha com pelo menos 12 caracteres.");
  }
  const existing = await findUserByEmail(email);
  if (existing) {
    console.log(`Admin ${email} já existe.`);
    return;
  }
  const pool = getPool();
  const [orgRows] = await pool.query("SELECT id, data FROM mesa_records WHERE entity_type = 'Organization' ORDER BY created_at ASC LIMIT 1");
  if (!orgRows.length) throw new Error("Organização não encontrada para criar admin.");
  const organizationId = orgRows[0].id;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const data = { id, email, full_name: "Administrador MesaOS", role: "admin", staff_role: "", organization_id: organizationId, establishment_id: "", password_hash: await hashPassword(password), created_date: now, updated_date: now };
  await pool.query("INSERT INTO mesa_records (id, entity_type, organization_id, establishment_id, lookup_email, lookup_slug, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [id, "User", organizationId, "", email, null, now, now, JSON.stringify(data)]);
  console.log(`Admin ${email} criado com sucesso.`);
};

run().catch((error) => { console.error(error); process.exit(1); }).finally(() => getPool().end());
