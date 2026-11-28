import "dotenv/config";
import { getPool, hashPassword } from "../lib/db.server.js";

const email = String(process.env.MESAOS_ADMIN_EMAIL || "").trim().toLowerCase();
const password = String(process.env.MESAOS_ADMIN_PASSWORD || "");

if (!email || !password) {
  console.error("MESAOS_ADMIN_EMAIL e MESAOS_ADMIN_PASSWORD devem estar configurados.");
  process.exit(1);
}

const [rows] = await getPool().query("SELECT id, data FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ? LIMIT 1", [email]);

if (!rows.length) {
  console.error(`Nenhum usuario encontrado para ${email}`);
  await getPool().end();
  process.exit(1);
}

const record = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
record.password_hash = await hashPassword(password);
record.updated_date = new Date().toISOString();

await getPool().query(
  "UPDATE mesa_records SET data = ?, updated_at = NOW(3) WHERE id = ?",
  [JSON.stringify(record), rows[0].id],
);

console.log(`Senha do admin ${email} atualizada com sucesso.`);
await getPool().end();
