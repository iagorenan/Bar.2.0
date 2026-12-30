import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testUrl = process.env.MYSQL_TEST_URL || "";
const enabled = Boolean(testUrl);
let databaseModule;
let service;
let tenantA;
let foreignEstablishmentId;
let foreignProductId;
let foreignOrderId;
let records = [];

describe.skipIf(!enabled)("MySQL tenant isolation integration", () => {
  beforeAll(async () => {
    const target = new URL(testUrl);
    const databaseName = decodeURIComponent(target.pathname.slice(1));
    if (!/(?:^|[_-])(test|spec|ci|audit)(?:$|[_-])/i.test(databaseName)) {
      throw new Error("MYSQL_TEST_URL must point to a disposable database with test/spec/ci/audit in its name.");
    }
    process.env.MYSQL_URL = testUrl;
    delete process.env.MYSQL_PASSWORD;
    databaseModule = await import("../src/lib/db.server.js");
    await databaseModule.ensureSchema();
    service = databaseModule.createEntityClient({ serviceRole: true });

    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();
    const estA = crypto.randomUUID();
    const estB = crypto.randomUUID();
    const productA = crypto.randomUUID();
    const productB = crypto.randomUUID();
    const orderB = crypto.randomUUID();
    foreignEstablishmentId = estB;
    foreignProductId = productB;
    foreignOrderId = orderB;
    records = [
      ["Product", productA], ["Product", productB], ["Order", orderB],
      ["Establishment", estA], ["Establishment", estB], ["Organization", orgA], ["Organization", orgB],
    ];

    await service.entities.Organization.create({ id: orgA, legal_name: "Tenant A integration", status: "active" });
    await service.entities.Organization.create({ id: orgB, legal_name: "Tenant B integration", status: "active" });
    await service.entities.Establishment.create({ id: estA, organization_id: orgA, name: "Establishment A", status: "active" });
    await service.entities.Establishment.create({ id: estB, organization_id: orgB, name: "Establishment B", status: "active" });
    await service.entities.Product.create({ id: productA, organization_id: orgA, establishment_id: estA, name: "Product A", price_cents: 100 });
    await service.entities.Product.create({ id: productB, organization_id: orgB, establishment_id: estB, name: "Product B", price_cents: 200 });
    await service.entities.Order.create({ id: orderB, organization_id: orgB, establishment_id: estB, items: [], total_cents: 200 });

    tenantA = databaseModule.createEntityClient({
      serviceRole: false,
      user: { id: crypto.randomUUID(), role: "user", organization_id: orgA, establishment_id: estA, staff_role: "CLIENT_OWNER" },
    });
  }, 30000);

  afterAll(async () => {
    if (service) {
      for (const [entity, id] of records) await service.entities[entity].delete(id).catch(() => {});
      await databaseModule.getPool().end();
    }
  }, 30000);

  it("hides another tenant's products even when the requested filter names it", async () => {
    const rows = await tenantA.entities.Product.filter({ establishment_id: foreignEstablishmentId });
    expect(rows).toEqual([]);
  });

  it("rejects foreign gets, edits, and deletes for products and orders", async () => {
    await expect(tenantA.entities.Product.get(foreignProductId)).rejects.toMatchObject({ status: 403 });
    await expect(tenantA.entities.Product.update(foreignProductId, { price_cents: 1 })).rejects.toMatchObject({ status: 403 });
    await expect(tenantA.entities.Product.delete(foreignProductId)).rejects.toMatchObject({ status: 403 });
    await expect(tenantA.entities.Order.get(foreignOrderId)).rejects.toMatchObject({ status: 403 });
  });
});
