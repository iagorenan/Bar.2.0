import "dotenv/config";
import crypto from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import mysql from "mysql2/promise";

const ENTITY_NAMES = new Set([
  "Organization", "User", "Plan", "Subscription", "SubscriptionInvoice", "PlatformAuditLog",
  "Establishment", "Category", "Product", "AddonGroup", "DiningTable", "Tab", "Order",
  "Payment", "CashSession", "ServiceCall", "DeliveryIntegration", "IntegrationEvent", "IntegrationProductMapping", "SmartPosTerminal", "Printer", "PlanAddon", "OrganizationModule", "Role", "UserPermission", "Customer", "Supplier", "SaaSVendor", "CommissionRule", "SaaSCommission", "EfiTransaction", "EfiWebhookEvent", "SaaSPayout", "EfiIntegrationConfig", "FiscalDocument", "SystemIncident", "AuditLog",
]);
const ESTABLISHMENT_ENTITIES = new Set(["Category", "Product", "AddonGroup", "DiningTable", "Tab", "Order", "Payment", "CashSession", "ServiceCall", "DeliveryIntegration", "IntegrationProductMapping", "IntegrationEvent", "SmartPosTerminal", "Printer", "Role", "UserPermission", "Customer", "Supplier", "AuditLog"]);
const ORGANIZATION_MANAGERS = new Set(["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER"]);

let pool;
let schemaReady;

export function getPool() {
  if (!pool) {
    if (!process.env.MYSQL_URL && !process.env.MYSQL_PASSWORD) {
      throw new Error("MYSQL_PASSWORD (ou MYSQL_URL) precisa estar configurado para iniciar o banco de dados.");
    }
    pool = mysql.createPool(process.env.MYSQL_URL || {
      host: process.env.MYSQL_HOST || "127.0.0.1",
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || "mesaos",
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE || "mesaos",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
      timezone: "Z",
    });
  }
  return pool;
}

async function runMigrations(db) {
  const connection = await db.getConnection();
  try {
    const [lockRows] = await connection.query("SELECT GET_LOCK('mesaos_schema_migrations', 30) AS acquired");
    if (Number(lockRows[0]?.acquired) !== 1) throw new Error("Could not acquire the database migration lock.");
    await connection.query("CREATE TABLE IF NOT EXISTS mesa_migrations (name VARCHAR(190) NOT NULL PRIMARY KEY, applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB");
    const directory = join(process.cwd(), "database", "migrations");
    let files = [];
    try { files = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort(); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    for (const name of files) {
      const [applied] = await connection.query("SELECT name FROM mesa_migrations WHERE name = ? LIMIT 1", [name]);
      if (applied.length) continue;
      const sql = await readFile(join(directory, name), "utf8");
      for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) await connection.query(statement);
      await connection.query("INSERT INTO mesa_migrations (name) VALUES (?)", [name]);
    }
  } finally {
    await connection.query("SELECT RELEASE_LOCK('mesaos_schema_migrations')").catch(() => {});
    connection.release();
  }
}

export async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getPool();
      const sql = await readFile(join(process.cwd(), "database", "schema.sql"), "utf8");
      for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) await db.query(statement);
      await runMigrations(db);
      await seedPlans();
      await seedFirstAdmin();
      await seedDemoRestaurant();
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

const stamp = (value = new Date()) => value.toISOString().slice(0, 23).replace("T", " ");
const safeEntity = (name) => {
  if (!ENTITY_NAMES.has(name)) throw Object.assign(new Error("Tipo de registro inválido."), { status: 404 });
  return name;
};
const toJson = (row) => {
  const value = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
  return { ...value, id: row.id, created_date: value.created_date || stamp(new Date(row.created_at)), updated_date: stamp(new Date(row.updated_at)) };
};
const fieldPath = (key) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) throw new Error("Campo de consulta inválido.");
  return `$.${key}`;
};

function whereSql(query = {}, values = []) {
  const clauses = [];
  for (const [key, raw] of Object.entries(query)) {
    if (key === "$or" && Array.isArray(raw)) {
      const options = raw.map((part) => `(${whereSql(part, values)})`);
      clauses.push(`(${options.join(" OR ")})`);
      continue;
    }
    const path = fieldPath(key);
    const col = `JSON_UNQUOTE(JSON_EXTRACT(data, '${path}'))`;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [op, value] of Object.entries(raw)) {
        const sqlOp = { $gte: ">=", $gt: ">", $lte: "<=", $lt: "<", $ne: "<>" }[op];
        if (op === "$in" && Array.isArray(value)) {
          if (value.length) {
            clauses.push(`${col} IN (${value.map(() => "?").join(",")})`);
            values.push(...value);
          } else {
            clauses.push("1=0");
          }
        } else if (sqlOp) { clauses.push(`${col} ${sqlOp} ?`); values.push(value); }
      }
    } else if (raw === null) clauses.push(`JSON_EXTRACT(data, '${path}') IS NULL`);
    else { clauses.push(`${col} = ?`); values.push(String(raw)); }
  }
  return clauses.join(" AND ") || "1=1";
}

export function createEntityClient({ user = null, serviceRole = true, executor = null, lockReads = false } = {}) {
  const client = { entities: {} };
  const database = executor || getPool();
  for (const entity of ENTITY_NAMES) {
    client.entities[entity] = {
      async list(options = {}) { return this.filter({}, options); },
      async filter(query = {}, options = {}) {
        await ensureSchema();
        const values = [entity];
        let where = whereSql(query, values);
        // User-facing queries are tenant-scoped even if the caller supplies another tenant ID.
        if (!serviceRole && user && user.role !== "admin" && entity !== "Plan") {
          where += " AND organization_id = ?"; values.push(user.organization_id || "");
          if (ESTABLISHMENT_ENTITIES.has(entity) || (entity === "Establishment" && !ORGANIZATION_MANAGERS.has(user.staff_role))) {
            where += " AND establishment_id = ?"; values.push(user.establishment_id || "");
          }
        }
        const sortValue = typeof options === "string" ? options : (options.sort || "-created_date");
        const descending = sortValue.startsWith("-");
        const sortField = sortValue.replace(/^-/, "");
        const sortCol = sortField === "created_date" ? "created_at" : `JSON_UNQUOTE(JSON_EXTRACT(data, '${fieldPath(sortField)}'))`;
        const limit = Math.max(1, Math.min(500, Number(options.limit || 500)));
        const offset = Math.max(0, Number(options.skip || 0));
        const [rows] = await database.query(`SELECT id, created_at, updated_at, data FROM mesa_records WHERE entity_type = ? AND ${where} ORDER BY ${sortCol} ${descending ? "DESC" : "ASC"} LIMIT ? OFFSET ?${lockReads ? " FOR UPDATE" : ""}`, [...values, limit, offset]);
        return rows.map(toJson).map((row) => entity === "User" ? stripPassword(row) : row);
      },
      async get(id) {
        await ensureSchema();
        const [rows] = await database.query(`SELECT id, created_at, updated_at, data FROM mesa_records WHERE entity_type = ? AND id = ? LIMIT 1${lockReads ? " FOR UPDATE" : ""}`, [entity, id]);
        if (!rows.length) throw Object.assign(new Error("Registro não encontrado."), { status: 404 });
        const row = toJson(rows[0]);
        if (!serviceRole && user && user.role !== "admin" && entity !== "Plan" && row.organization_id !== user.organization_id) throw Object.assign(new Error("Acesso negado."), { status: 403 });
        if (!serviceRole && user && user.role !== "admin" && (ESTABLISHMENT_ENTITIES.has(entity) || (entity === "Establishment" && !ORGANIZATION_MANAGERS.has(user.staff_role))) && row.establishment_id !== user.establishment_id) throw Object.assign(new Error("Acesso negado."), { status: 403 });
        return row;
      },
      async create(input) {
        await ensureSchema();
        const id = input.id || crypto.randomUUID();
        const now = stamp();
        const data = { ...input, id, created_date: input.created_date || now, updated_date: now };
        await database.query("INSERT INTO mesa_records (id, entity_type, organization_id, establishment_id, lookup_email, lookup_slug, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [id, entity, data.organization_id || null, data.establishment_id || null, data.email?.toLowerCase() || null, data.slug || null, now, now, JSON.stringify(data)]);
        return entity === "User" ? stripPassword(data) : data;
      },
      async update(id, patch) {
        const old = await this.get(id);
        const merged = { ...old, ...patch, id, updated_date: stamp() };
        const now = stamp();
        await database.query("UPDATE mesa_records SET organization_id = ?, establishment_id = ?, lookup_email = ?, lookup_slug = ?, updated_at = ?, data = ? WHERE id = ? AND entity_type = ?", [merged.organization_id || null, merged.establishment_id || null, merged.email?.toLowerCase() || null, merged.slug || null, now, JSON.stringify(merged), id, entity]);
        const [rows] = await database.query("SELECT id, created_at, updated_at, data FROM mesa_records WHERE id = ? AND entity_type = ? LIMIT 1", [id, entity]);
        if (!rows.length) throw Object.assign(new Error("A gravação não foi confirmada no banco de dados."), { status: 409 });
        const persisted = toJson(rows[0]);
        return entity === "User" ? stripPassword(persisted) : persisted;
      },
      async updateMany(query, operation) {
        await ensureSchema();
        const values = [entity];
        const where = whereSql(query, values);
        const [rows] = await database.query(`SELECT id, created_at, updated_at, data FROM mesa_records WHERE entity_type = ? AND ${where}${lockReads ? " FOR UPDATE" : ""}`, values);
        const patch = operation?.$set || operation || {};
        for (const row of rows) await this.update(row.id, patch);
        return { modifiedCount: rows.length };
      },
      async delete(id) { await this.get(id); await database.query("DELETE FROM mesa_records WHERE entity_type = ? AND id = ?", [entity, id]); return { id }; },
    };
  }
  return client;
}

export async function withTransaction(callback) {
  await ensureSchema();
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const client = createEntityClient({ executor: connection, lockReads: true });
    const result = await callback(client, connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

export function stripPassword(user) {
  if (!user) return user;
  const { password_hash, ...safe } = user;
  return safe;
}

export async function findUserFromRequest(request) {
  await ensureSchema();
  const token = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith("mesaos_session="))?.slice("mesaos_session=".length);
  if (!token) return null;
  const hash = crypto.createHash("sha256").update(decodeURIComponent(token)).digest("hex");
  const [rows] = await getPool().query("SELECT r.data FROM mesa_sessions s JOIN mesa_records r ON r.id = s.user_id AND r.entity_type = 'User' WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3) LIMIT 1", [hash]);
  if (!rows.length) return null;
  const data = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  if (!isSessionUserActive(data)) return null;
  return stripPassword(data);
}

export function isSessionUserActive(user) {
  return Boolean(user && (!user.status || ["active", "ACTIVE"].includes(user.status)));
}

export async function createSession(userId) {
  await ensureSchema();
  const token = crypto.randomBytes(32).toString("base64url");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const expiry = new Date(Date.now() + 30 * 86400000);
  await getPool().query("INSERT INTO mesa_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [hash, userId, stamp(expiry)]);
  return { token, expires: expiry };
}

export async function findUserByEmail(email) {
  await ensureSchema();
  const [rows] = await getPool().query("SELECT id, data FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ? LIMIT 1", [email.toLowerCase()]);
  if (!rows.length) return null;
  const value = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  return { ...value, id: rows[0].id };
}

export async function findUserById(id) {
  await ensureSchema();
  const [rows] = await getPool().query("SELECT id, data FROM mesa_records WHERE entity_type = 'User' AND id = ? LIMIT 1", [id]);
  if (!rows.length) return null;
  const value = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  return { ...value, id: rows[0].id };
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const actual = await new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, key) => err ? reject(err) : resolve(key.toString("hex"))));
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(hash, "hex"));
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = await new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, key) => err ? reject(err) : resolve(key.toString("hex"))));
  return `${salt}:${hash}`;
}

async function seedPlans() {
  const db = getPool();
  const [rows] = await db.query("SELECT COUNT(*) AS total FROM mesa_records WHERE entity_type = 'Plan'");
  if (Number(rows[0].total)) return;
  const plans = [
    { name: "Starter", description: "Para começar a organizar a operação.", monthly_price_cents: 4990, annual_price_cents: 49900, trial_days: 14, establishment_limit: 1, user_limit: 3, device_limit: 1, features: ["pos", "tables", "reports"], status: "active", sort_order: 1 },
    { name: "Professional", description: "Mais canais e equipe para crescer.", monthly_price_cents: 9990, annual_price_cents: 99900, trial_days: 14, establishment_limit: 2, user_limit: 10, device_limit: 6, features: ["pos", "tables", "reports", "qr_menu", "delivery", "team"], status: "active", sort_order: 2 },
    { name: "Business", description: "Gestão completa para operações maiores.", monthly_price_cents: 19990, annual_price_cents: 199900, trial_days: 14, establishment_limit: 5, user_limit: 30, device_limit: 15, features: ["pos", "tables", "reports", "qr_menu", "delivery", "team"], status: "active", sort_order: 3 },
  ];
  for (const plan of plans) {
    const id = crypto.randomUUID();
    const now = stamp();
    const data = { ...plan, id, created_date: now, updated_date: now };
    await db.query("INSERT INTO mesa_records (id, entity_type, created_at, updated_at, data) VALUES (?, 'Plan', ?, ?, ?)", [id, now, now, JSON.stringify(data)]);
  }
}

async function seedFirstAdmin() {
  const email = String(process.env.MESAOS_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.MESAOS_ADMIN_PASSWORD || "");
  if (!email || !password) return;
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12)
    throw new Error("A conta admin inicial requer e-mail válido e senha com pelo menos 12 caracteres.");
  const [existing] = await getPool().query("SELECT id FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ? LIMIT 1", [email]);
  if (existing.length) return;
  const id = crypto.randomUUID();
  const now = stamp();
  const data = { id, email, full_name: "Administrador MesaOS", role: "admin", staff_role: "", organization_id: "", establishment_id: "", password_hash: await hashPassword(password), created_date: now, updated_date: now };
  await getPool().query("INSERT INTO mesa_records (id, entity_type, lookup_email, created_at, updated_at, data) VALUES (?, 'User', ?, ?, ?, ?)", [id, email, now, now, JSON.stringify(data)]);
}

async function seedDemoRestaurant() {
  const email = String(process.env.MESAOS_DEMO_RESTAURANT_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.MESAOS_DEMO_RESTAURANT_PASSWORD || "");
  if (!email || !password) return;
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12)
    throw new Error("A conta de demonstração requer e-mail válido e senha com pelo menos 12 caracteres.");

  const [existing] = await getPool().query("SELECT id FROM mesa_records WHERE entity_type = 'User' AND lookup_email = ? LIMIT 1", [email]);
  if (existing.length) return;

  const [planRows] = await getPool().query("SELECT id, data FROM mesa_records WHERE entity_type = 'Plan' ORDER BY created_at ASC LIMIT 1");
  if (!planRows.length) throw new Error("Nenhum plano inicial foi encontrado para a conta de demonstração.");
  const plan = typeof planRows[0].data === "string" ? JSON.parse(planRows[0].data) : planRows[0].data;
  const now = stamp();
  const trialEnd = new Date(Date.now() + Number(plan.trial_days || 14) * 86400000).toISOString();
  const organizationId = crypto.randomUUID();
  const establishmentId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const categoryId = crypto.randomUUID();
  const write = async (entity, id, values) => {
    const data = { ...values, id, created_date: now, updated_date: now };
    await getPool().query(
      "INSERT INTO mesa_records (id, entity_type, organization_id, establishment_id, lookup_email, lookup_slug, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, entity, data.organization_id || null, data.establishment_id || null, data.email?.toLowerCase() || null, data.slug || null, now, now, JSON.stringify(data)],
    );
  };

  await write("Organization", organizationId, {
    organization_id: organizationId,
    legal_name: "Bistrô Demonstração",
    trade_name: "Bistrô Demonstração",
    email,
    status: "active",
  });
  await write("Establishment", establishmentId, {
    organization_id: organizationId,
    name: "Bistrô Demonstração",
    slug: "bistro-demonstracao",
    city: "São Paulo",
    description: "Restaurante de demonstração do MesaOS.",
    primary_color: "#BC4A22",
    is_open: true,
    status: "active",
    storefront_enabled: true,
    delivery_enabled: true,
    pickup_enabled: true,
    qr_menu_enabled: true,
    delivery_zones: [],
    payment_cash_enabled: true,
    payment_card_enabled: true,
    payment_pix_enabled: true,
  });
  await write("Subscription", crypto.randomUUID(), {
    organization_id: organizationId,
    organization_name: "Bistrô Demonstração",
    plan_id: planRows[0].id,
    plan_name: plan.name,
    status: "TRIALING",
    billing_cycle: "monthly",
    amount_cents: Number(plan.monthly_price_cents || 0),
    provider: "manual",
    started_at: new Date().toISOString(),
    current_period_start: new Date().toISOString(),
    current_period_end: trialEnd,
    next_billing_at: trialEnd,
    trial_ends_at: trialEnd,
  });
  await write("Category", categoryId, {
    organization_id: organizationId,
    establishment_id: establishmentId,
    name: "Pratos principais",
    sort_order: 0,
    active: true,
  });
  await write("Product", crypto.randomUUID(), {
    organization_id: organizationId,
    establishment_id: establishmentId,
    name: "Hambúrguer da casa",
    description: "Pão brioche, hambúrguer artesanal e queijo.",
    price_cents: 3290,
    category_id: categoryId,
    available: true,
    delivery_enabled: true,
    qr_menu_enabled: true,
  });
  await write("User", userId, {
    email,
    full_name: "Responsável do Restaurante Demo",
    role: "user",
    staff_role: "CLIENT_OWNER",
    organization_id: organizationId,
    establishment_id: establishmentId,
    password_hash: await hashPassword(password),
  });

  // Habilita os módulos do plano para a organização demo
  const moduleKeys = Array.isArray(plan.features) ? plan.features : [];
  for (const key of moduleKeys) {
    await write("OrganizationModule", crypto.randomUUID(), {
      organization_id: organizationId,
      module_key: key,
      status: "active",
      source: "plan",
    });
  }
}

export const knownEntities = [...ENTITY_NAMES];
