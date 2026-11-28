import "dotenv/config";
import { ensureSchema, getPool } from "../src/lib/db.server.js";

try {
  await ensureSchema();
  console.log("Banco MesaOS inicializado no MySQL. Planos iniciais conferidos.");
} catch (error) {
  console.error(`Não foi possível inicializar o MySQL: ${error.message}`);
  process.exitCode = 1;
} finally {
  await getPool().end();
}
