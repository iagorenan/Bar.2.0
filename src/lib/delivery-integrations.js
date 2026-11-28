// Contrato neutro para provedores. Não contém endpoints, credenciais ou chamadas externas.
export const DELIVERY_PROVIDERS = [
  { key: "ifood", name: "iFood", status: "sandbox", capabilities: ["orders", "catalog", "webhooks", "status", "stock", "payments"] },
  { key: "uber_eats", name: "Uber Eats", status: "sandbox", capabilities: ["orders", "catalog", "webhooks", "status", "stock", "payments"] },
  { key: "99food", name: "99Food", status: "sandbox", capabilities: ["orders", "catalog", "webhooks", "status", "stock"] },
  { key: "custom", name: "Outro provedor", status: "sandbox", capabilities: ["orders", "catalog", "webhooks", "status", "stock", "payments"] },
];

export const DELIVERY_SYNC_TYPES = ["order", "catalog", "status", "stock", "payment"];

export function createSandboxAdapter(providerKey) {
  const provider = DELIVERY_PROVIDERS.find((item) => item.key === providerKey);
  const result = (operation, input = {}) => ({
    accepted: true,
    sandbox: true,
    provider: providerKey,
    operation,
    idempotency_key: input.idempotency_key || `${providerKey}:${operation}:${Date.now()}`,
    data: input,
  });
  return {
    providerKey,
    provider,
    supported: Boolean(provider),
    sandbox: true,
    async orders(input) { return result("orders", input); },
    async catalog(input) { return result("catalog", input); },
    async status(input) { return result("status", input); },
    async stock(input) { return result("stock", input); },
    async payments(input) { return result("payments", input); },
    async sync(input = {}) {
      const operation = DELIVERY_SYNC_TYPES.includes(input.type) ? input.type : "status";
      return result(operation, input);
    },
  };
}
