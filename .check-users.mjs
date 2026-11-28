import "dotenv/config";
import { createEntityClient, getPool } from "../src/lib/db.server.js";

try {
  const client = createEntityClient();
  const users = await client.entities.User.list({});
  console.log(`Total users: ${users.length}`);
  for (const u of users) {
    console.log(`  - ${u.email} | role: ${u.role} | name: ${u.full_name}`);
  }
} catch (e) {
  console.error("Erro:", e.message);
  process.exit(1);
} finally {
  await getPool().end();
}
