import "dotenv/config";
import crypto from "node:crypto";
import { ensureSchema, getPool, hashPassword, findUserByEmail } from "../src/lib/db.server.js";

const email = String(process.env.MESAOS_DEMO_RESTAURANT_EMAIL || "").trim().toLowerCase();
const password = String(process.env.MESAOS_DEMO_RESTAURANT_PASSWORD || "");
const seedKey = "bar-demo-v1";
const stamp = () => new Date().toISOString().slice(0, 23).replace("T", " ");

if (!email || !/^\S+@\S+\.\S+$/.test(email) || password.length < 12) throw new Error("Configure MESAOS_DEMO_RESTAURANT_EMAIL e MESAOS_DEMO_RESTAURANT_PASSWORD com senha de pelo menos 12 caracteres.");

const run = async () => {
  await ensureSchema();
  const pool = getPool();
  const account = await findUserByEmail(email);
  if (!account?.organization_id || !account.establishment_id) throw new Error("A conta demo ainda não foi criada. Execute o primeiro boot com as variáveis da demo configuradas.");
  const organizationId = account.organization_id;
  const establishmentId = account.establishment_id;
  const now = stamp();
  const records = [];

  const exists = async (entity, key) => {
    const [rows] = await pool.query("SELECT id FROM mesa_records WHERE entity_type = ? AND organization_id = ? AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.demo_seed_key')) = ? LIMIT 1", [entity, organizationId, key]);
    return rows[0]?.id || null;
  };
  const write = async (entity, values, key) => {
    const existing = await exists(entity, key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    const data = { ...values, id, demo_seed_key: key, created_date: now, updated_date: now };
    await pool.query("INSERT INTO mesa_records (id, entity_type, organization_id, establishment_id, lookup_email, lookup_slug, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [id, entity, data.organization_id || organizationId, data.establishment_id || establishmentId, data.email?.toLowerCase() || null, data.slug || null, now, now, JSON.stringify(data)]);
    records.push(`${entity}:${key}`);
    return id;
  };

  const categories = [
    ["hamburgueres", "Hambúrgueres"], ["porcoes", "Porções"], ["bebidas", "Bebidas"], ["drinks", "Drinks"],
  ];
  const categoryIds = {};
  for (const [key, name] of categories) categoryIds[key] = await write("Category", { organization_id: organizationId, establishment_id: establishmentId, name, sort_order: categories.findIndex(([item]) => item === key), active: true }, `category-${key}`);

  const products = [
    ["hamburguer-classico", "Clássico da Casa", "Pão brioche, carne artesanal, queijo e molho especial.", 3290, "hamburgueres"],
    ["hamburguer-bacon", "Bacon & Cheddar", "Carne artesanal, bacon crocante e cheddar cremoso.", 3890, "hamburgueres"],
    ["hamburguer-veg", "Veggie Garden", "Hambúrguer vegetal, folhas, tomate e molho da casa.", 3490, "hamburgueres"],
    ["batata", "Batata rústica", "Porção com páprica e molho especial.", 1890, "porcoes"],
    ["onion-rings", "Onion rings", "Anéis de cebola crocantes.", 1690, "porcoes"],
    ["frango", "Tiras de frango", "Tiras empanadas com molho barbecue.", 2390, "porcoes"],
    ["refrigerante", "Refrigerante lata", "Coca-Cola, Guaraná ou Sprite.", 650, "bebidas"],
    ["agua", "Água mineral", "Com ou sem gás.", 450, "bebidas"],
    ["suco", "Suco natural", "Laranja, limão ou maracujá.", 990, "bebidas"],
    ["caipirinha", "Caipirinha da casa", "Cachaça, limão e açúcar.", 1890, "drinks"],
    ["gin", "Gin tônica", "Gin, tônica e botânicos.", 2490, "drinks"],
    ["mocktail", "Mocktail tropical", "Abacaxi, maracujá e hortelã.", 1590, "drinks"],
  ];
  const productIds = {};
  for (const [key, name, description, price, category] of products) productIds[key] = await write("Product", { organization_id: organizationId, establishment_id: establishmentId, name, description, price_cents: price, category_id: categoryIds[category], available: true, active: true, track_stock: false, stock_quantity: 0, delivery_enabled: true, qr_menu_enabled: true }, `product-${key}`);

  const waiterId = await write("User", { organization_id: organizationId, establishment_id: establishmentId, email: `garcom.demo+${organizationId.slice(0, 8)}@bar.demo`, full_name: "Marina Oliveira", role: "user", staff_role: "WAITER", status: "active", password_hash: await hashPassword(password), must_change_password: false }, "waiter-marina");
  await write("User", { organization_id: organizationId, establishment_id: establishmentId, email: `caixa.demo+${organizationId.slice(0, 8)}@bar.demo`, full_name: "Rafael Santos", role: "user", staff_role: "CASHIER", status: "active", password_hash: await hashPassword(password), must_change_password: false }, "cashier-rafael");

  for (let index = 1; index <= 8; index += 1) await write("DiningTable", { organization_id: organizationId, establishment_id: establishmentId, label: String(index).padStart(2, "0"), seats: index % 3 === 0 ? 6 : 4, status: index === 3 ? "occupied" : index === 6 ? "reserved" : "free", waiter_id: waiterId, waiter_name: "Marina Oliveira", qr_token: crypto.randomUUID().replace(/-/g, ""), qr_revoked: false }, `table-${index}`);

  await write("Customer", { organization_id: organizationId, establishment_id: establishmentId, name: "Cliente Demonstração", email: `cliente.demo+${organizationId.slice(0, 8)}@bar.demo`, phone: "(11) 99999-0000", notes: "Cadastro de apresentação", active: true }, "customer-main");
  await write("Supplier", { organization_id: organizationId, establishment_id: establishmentId, name: "Distribuidora Demo", document: "", email: `fornecedor.demo+${organizationId.slice(0, 8)}@bar.demo`, phone: "(11) 3333-0000", active: true }, "supplier-main");
  await write("CashSession", { organization_id: organizationId, establishment_id: establishmentId, status: "open", opening_cents: 50000, sales_cents: 0, cash_sales_cents: 0, opened_by: "Rafael Santos", opened_at: new Date().toISOString() }, "cash-open");

  const tableId = await exists("DiningTable", "table-03");
  const orderId = await write("Order", { organization_id: organizationId, establishment_id: establishmentId, code: "DEMO-0001", channel: "POS", status: "PREPARING", payment_status: "PENDING", delivery_type: "dine_in", table_id: tableId || "", table_label: "03", items: [{ product_id: productIds["hamburguer-classico"], name: "Clássico da Casa", quantity: 2, unit_price_cents: 3290, total_cents: 6580 }, { product_id: productIds.batata, name: "Batata rústica", quantity: 1, unit_price_cents: 1890, total_cents: 1890 }], subtotal_cents: 8470, total_cents: 8470, paid_cents: 0, notes: "Pedido de apresentação", created_by_name: "Marina Oliveira" }, "order-main");
  await write("Order", { organization_id: organizationId, establishment_id: establishmentId, code: "DEMO-0002", channel: "DELIVERY", status: "READY", payment_status: "PAID", delivery_type: "delivery", items: [{ product_id: productIds["caipirinha"], name: "Caipirinha da casa", quantity: 2, unit_price_cents: 1890, total_cents: 3780 }], subtotal_cents: 3780, delivery_fee_cents: 500, total_cents: 4280, paid_cents: 4280, customer_name: "Cliente Demonstração", notes: "Entrega de apresentação", created_by_name: "Sistema" }, "order-delivery");
  await write("Payment", { organization_id: organizationId, establishment_id: establishmentId, order_id: orderId, amount_cents: 0, currency: "BRL", method: "cash", provider: "demo", status: "PENDING", received_by: "Rafael Santos", notes: "Pagamento pendente de apresentação" }, "payment-pending");
  await write("Printer", { organization_id: organizationId, establishment_id: establishmentId, name: "Cozinha principal", sector: "kitchen", connection_type: "browser", ip_address: "", port: 9100, paper_width: "80", active: true, auto_print: false, categories: [categoryIds.porcoes, categoryIds.hamburgueres] }, "printer-kitchen");

  console.log(`Seed demo concluído: ${records.length} registros novos para ${email}.`);
};

run().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => getPool().end());
