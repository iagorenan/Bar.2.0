import { brl } from "@/lib/format";

const fail = (message) => Object.assign(new Error(message), { status: 400 });

const priceFor = (product, channel) => {
  if (channel === "DELIVERY" && product.delivery_price_cents > 0) return Number(product.delivery_price_cents);
  if (channel === "QR_MENU" && product.qr_menu_price_cents > 0) return Number(product.qr_menu_price_cents);
  return Number(product.price_cents || 0);
};

/**
 * Recalcula cada item a partir do catálogo gravado. O preço enviado pelo cliente
 * nunca é usado: apenas produto, quantidade e nomes de adicionais são lidos da entrada.
 */
export async function buildOrderLines(db, { establishmentId, channel, rawItems }) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw fail("Adicione ao menos um item ao pedido.");
  if (rawItems.length > 80) throw fail("Pedido grande demais.");

  const ids = [...new Set(rawItems.map((i) => String(i?.product_id || "")))].filter(Boolean);
  if (ids.length === 0) throw fail("Itens inválidos.");

  const products = await db.entities.Product.filter({ establishment_id: establishmentId, id: { $in: ids } });
  const byId = new Map(products.map((p) => [p.id, p]));
  const addonIds = [...new Set(products.flatMap((p) => p.addon_group_ids || []))];
  const groups = addonIds.length
    ? await db.entities.AddonGroup.filter({ establishment_id: establishmentId, id: { $in: addonIds } })
    : [];
  const groupById = new Map(groups.map((g) => [g.id, g]));

  const lines = rawItems.map((raw) => {
    const product = byId.get(String(raw?.product_id || ""));
    if (!product) throw fail("Um dos produtos não está mais disponível.");
    if (product.available === false) throw fail(`${product.name} está indisponível.`);
    if (channel === "DELIVERY" && product.delivery_enabled === false)
      throw fail(`${product.name} não é vendido no delivery.`);
    if (channel === "QR_MENU" && product.qr_menu_enabled === false)
      throw fail(`${product.name} não está no cardápio da mesa.`);

    const quantity = Math.max(1, Math.min(99, Math.floor(Number(raw?.quantity) || 1)));
    const unit = priceFor(product, channel);

    const chosen = Array.isArray(raw?.addons) ? raw.addons.slice(0, 20).map(String) : [];
    const selectedByGroup = new Map();
    const addons = chosen.map((name) => {
      for (const gid of product.addon_group_ids || []) {
        const item = (groupById.get(gid)?.items || []).find((i) => i.name === name);
        if (item) {
          selectedByGroup.set(gid, (selectedByGroup.get(gid) || 0) + 1);
          return { name: item.name, price_cents: Number(item.price_cents || 0) };
        }
      }
      throw fail(`Adicional inválido para ${product.name}.`);
    });

    for (const groupId of product.addon_group_ids || []) {
      const group = groupById.get(groupId);
      if (!group) throw fail(`Grupo de adicionais indisponível para ${product.name}.`);
      const selected = selectedByGroup.get(groupId) || 0;
      const minimum = Math.max(0, Number(group.min_select || 0));
      const maximum = Math.max(minimum, Number(group.max_select ?? 20));
      if (selected < minimum) throw fail(`Selecione ao menos ${minimum} adicional(is) em ${group.name}.`);
      if (selected > maximum) throw fail(`Selecione no máximo ${maximum} adicional(is) em ${group.name}.`);
    }

    const addonTotal = addons.reduce((s, a) => s + a.price_cents, 0);

    return {
      product_id: product.id,
      name: product.name,
      quantity,
      unit_price_cents: unit,
      addons,
      notes: String(raw?.notes || "").slice(0, 240),
      sector: product.production_sector || "kitchen",
      total_cents: (unit + addonTotal) * quantity,
      track_stock: !!product.track_stock,
    };
  });

  return { lines, subtotalCents: lines.reduce((s, l) => s + l.total_cents, 0) };
}

export const cleanLines = (lines) =>
  lines.map(({ track_stock, ...line }) => line);

export async function restoreStock(db, lines) {
  const needed = new Map();
  for (const line of lines || []) {
    if (!line.track_stock) continue;
    needed.set(line.product_id, (needed.get(line.product_id) || 0) + Number(line.quantity || 0));
  }
  for (const [productId, quantity] of needed) {
    const product = await db.entities.Product.get(productId);
    if (product) await db.entities.Product.update(productId, { stock_quantity: Number(product.stock_quantity || 0) + quantity });
  }
}

/** Baixa de estoque com conferência imediatamente após a escrita. */
export async function commitStock(db, lines) {
  const needed = new Map();
  for (const line of lines) {
    if (!line.track_stock) continue;
    needed.set(line.product_id, (needed.get(line.product_id) || 0) + line.quantity);
  }
  for (const [productId, quantity] of needed) {
    const current = await db.entities.Product.get(productId);
    const available = Number(current.stock_quantity || 0);
    if (available < quantity) throw fail(`Estoque insuficiente de ${current.name}.`);
    await db.entities.Product.update(productId, { stock_quantity: available - quantity });
    const after = await db.entities.Product.get(productId);
    if (Number(after.stock_quantity || 0) < 0) {
      await db.entities.Product.update(productId, { stock_quantity: available });
      throw fail(`Estoque de ${current.name} mudou durante o pedido. Tente novamente.`);
    }
  }
}

const normalize = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

export function deliveryQuote(establishment, { deliveryType, neighborhood, subtotalCents }) {
  const eta = Number(establishment.estimated_delivery_minutes || 40);
  if (deliveryType === "pickup") return { feeCents: 0, etaMinutes: eta };

  const zones = establishment.delivery_zones || [];
  const zone = neighborhood ? zones.find((z) => normalize(z.name) === normalize(neighborhood)) : null;

  if (zones.length > 0 && !zone) throw fail("Ainda não entregamos nesse bairro. Confira o bairro informado.");

  const feeCents = Number(zone ? zone.fee_cents || 0 : establishment.delivery_fee_cents || 0);
  const minimum = Number(zone ? zone.minimum_order_cents || 0 : establishment.minimum_order_cents || 0);

  if (minimum > 0 && subtotalCents < minimum)
    throw fail(`O pedido mínimo para esse endereço é ${brl(minimum)}.`);

  return { feeCents, etaMinutes: Number(zone?.eta_minutes || eta) };
}

export const orderCode = () =>
  `#${Date.now().toString(36).slice(-4).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;

export const tabCode = () => `#A${Date.now().toString(36).slice(-4).toUpperCase()}`;
