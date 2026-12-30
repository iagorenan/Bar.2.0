import { describe, expect, it, vi } from "vitest";
import { buildOrderLines } from "../src/lib/order-core.js";

const product = {
  id: "product-a",
  establishment_id: "est-a",
  name: "Sanduíche",
  price_cents: 2500,
  addon_group_ids: ["group-a"],
  available: true,
};
const group = {
  id: "group-a",
  establishment_id: "est-a",
  name: "Ponto",
  min_select: 1,
  max_select: 1,
  items: [{ name: "Queijo", price_cents: 350 }, { name: "Bacon", price_cents: 500 }],
};

function catalogDb({ products = [product], groups = [group] } = {}) {
  return { entities: {
    Product: { filter: vi.fn(async ({ establishment_id }) => products.filter((item) => item.establishment_id === establishment_id)) },
    AddonGroup: { filter: vi.fn(async ({ establishment_id }) => groups.filter((item) => item.establishment_id === establishment_id)) },
  } };
}

describe("server order calculation", () => {
  it("uses catalog price and enforces required modifier counts", async () => {
    const db = catalogDb();
    await expect(buildOrderLines(db, {
      establishmentId: "est-a",
      channel: "POS",
      rawItems: [{ product_id: "product-a", quantity: 1, price_cents: 1, addons: [] }],
    })).rejects.toThrow(/ao menos 1 adicional/i);

    const result = await buildOrderLines(db, {
      establishmentId: "est-a",
      channel: "POS",
      rawItems: [{ product_id: "product-a", quantity: 2, price_cents: 1, addons: ["Queijo"] }],
    });
    expect(result.subtotalCents).toBe(5700);
    expect(result.lines[0].unit_price_cents).toBe(2500);
  });

  it("rejects selections above a modifier group's maximum", async () => {
    await expect(buildOrderLines(catalogDb(), {
      establishmentId: "est-a",
      channel: "POS",
      rawItems: [{ product_id: "product-a", quantity: 1, addons: ["Queijo", "Bacon"] }],
    })).rejects.toThrow(/1 adicional/i);
  });

  it("does not resolve products or modifier groups from another establishment", async () => {
    const db = catalogDb();
    await expect(buildOrderLines(db, {
      establishmentId: "est-b",
      channel: "POS",
      rawItems: [{ product_id: "product-a", quantity: 1, addons: ["Queijo"] }],
    })).rejects.toThrow(/produtos/i);
    expect(db.entities.Product.filter).toHaveBeenCalledWith({ establishment_id: "est-b", id: { $in: ["product-a"] } });
  });
});
