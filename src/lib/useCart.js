import { useMemo, useState } from "react";

export function useCart() {
  const [lines, setLines] = useState([]);

  const add = (product, { quantity = 1, addons = [], notes = "" } = {}) => {
    const key = `${product.id}|${addons.map((a) => a.name).sort().join(",")}|${notes}`;
    setLines((prev) => {
      const found = prev.find((line) => line.key === key);
      if (found)
        return prev.map((line) => (line.key === key ? { ...line, quantity: line.quantity + quantity } : line));
      return [
        ...prev,
        {
          key,
          product_id: product.id,
          name: product.name,
          unit_price_cents: product.price_cents,
          addons,
          notes,
          quantity,
        },
      ];
    });
  };

  const setQuantity = (key, quantity) =>
    setLines((prev) =>
      quantity <= 0
        ? prev.filter((line) => line.key !== key)
        : prev.map((line) => (line.key === key ? { ...line, quantity } : line)),
    );

  const clear = () => setLines([]);

  const subtotal = useMemo(
    () =>
      lines.reduce(
        (sum, line) =>
          sum + (line.unit_price_cents + line.addons.reduce((s, a) => s + a.price_cents, 0)) * line.quantity,
        0,
      ),
    [lines],
  );

  return { lines, add, setQuantity, clear, subtotal, count: lines.reduce((s, l) => s + l.quantity, 0) };
}