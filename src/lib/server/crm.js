import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { authorize } from "@/lib/server/authorization";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const customerInput = z.object({ name: z.string().trim().min(2).max(120), phone: z.string().trim().max(30).optional(), email: z.string().email().max(254).optional().or(z.literal("")), notes: z.string().max(500).optional() });
const supplierInput = z.object({ name: z.string().trim().min(2).max(120), document: z.string().trim().max(30).optional(), phone: z.string().trim().max(30).optional(), email: z.string().email().max(254).optional().or(z.literal("")), notes: z.string().max(500).optional() });

async function context(db, context) {
  const user = await db.entities.User.get(context.user.id);
  if (!user?.organization_id || !user.establishment_id || user.status && user.status !== "active") throw fail("Estabelecimento não autorizado.", 403);
  return user;
}

export const listCustomers = createServerFn({ method: "POST" }).validator(z.object({ search: z.string().max(100).optional() })).middleware([requireUser]).handler(async ({ data, context: requestContext }) => {
  const db = requestContext.getDatabase();
  const user = await context(db, requestContext);
  await authorize(db, user, "customers.view");
  const customers = await db.entities.Customer.filter({ organization_id: user.organization_id, establishment_id: user.establishment_id });
  const search = (data.search || "").toLowerCase();
  return customers.filter((customer) => !search || [customer.name, customer.email, customer.phone].some((value) => String(value || "").toLowerCase().includes(search)));
});

export const createCustomer = createServerFn({ method: "POST" }).validator(customerInput).middleware([requireUser]).handler(async ({ data, context: requestContext }) => {
  const db = requestContext.getDatabase();
  const user = await context(db, requestContext);
  await authorize(db, user, "customers.create");
  const id = crypto.randomUUID();
  return db.entities.Customer.create({ id, ...data, organization_id: user.organization_id, establishment_id: user.establishment_id, created_by: user.id, total_orders: 0, total_spent_cents: 0, last_order_at: null });
});

export const listSuppliers = createServerFn({ method: "POST" }).validator(z.object({ search: z.string().max(100).optional() })).middleware([requireUser]).handler(async ({ data, context: requestContext }) => {
  const db = requestContext.getDatabase();
  const user = await context(db, requestContext);
  await authorize(db, user, "suppliers.view");
  const suppliers = await db.entities.Supplier.filter({ organization_id: user.organization_id, establishment_id: user.establishment_id });
  const search = (data.search || "").toLowerCase();
  return suppliers.filter((supplier) => !search || [supplier.name, supplier.document, supplier.email, supplier.phone].some((value) => String(value || "").toLowerCase().includes(search)));
});

export const createSupplier = createServerFn({ method: "POST" }).validator(supplierInput).middleware([requireUser]).handler(async ({ data, context: requestContext }) => {
  const db = requestContext.getDatabase();
  const user = await context(db, requestContext);
  await authorize(db, user, "suppliers.manage");
  return db.entities.Supplier.create({ id: crypto.randomUUID(), ...data, organization_id: user.organization_id, establishment_id: user.establishment_id, created_by: user.id, status: "active" });
});
