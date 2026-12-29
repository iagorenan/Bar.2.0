const SESSION_MARKER = "mesaos_session_present";

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: "include", ...options, headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers } });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(result?.error || "Não foi possível concluir a operação."), { status: response.status, data: result });
  return result;
}

const entityApi = (entity) => ({
  async list(options = {}) { return this.filter({}, options); },
  async filter(query = {}, options = {}) {
    const params = new URLSearchParams({ query: JSON.stringify(query) });
    if (typeof options === "string") params.set("sort", options);
    else for (const key of ["sort", "limit", "skip"]) if (options[key] !== undefined) params.set(key, options[key]);
    const records = await request(`/api/entities/${encodeURIComponent(entity)}?${params}`);
    const list = Array.isArray(records) ? records : [];
    list.items = list;
    return list;
  },
  async get(id) { return request(`/api/entities/${encodeURIComponent(entity)}?id=${encodeURIComponent(id)}`); },
  async create(data) { return request(`/api/entities/${encodeURIComponent(entity)}`, { method: "POST", body: JSON.stringify({ action: "create", data }) }); },
  async update(id, data) { return request(`/api/entities/${encodeURIComponent(entity)}?id=${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ action: "update", data }) }); },
  async delete(id) { return request(`/api/entities/${encodeURIComponent(entity)}?id=${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ action: "delete" }) }); },
});

const entityNames = ["Organization", "User", "Plan", "PlanAddon", "OrganizationModule", "Subscription", "SubscriptionInvoice", "PlatformAuditLog", "Customer", "Supplier", "SaaSVendor", "CommissionRule", "SaaSCommission", "EfiTransaction", "EfiWebhookEvent", "SaaSPayout", "EfiIntegrationConfig", "SystemIncident", "Establishment", "Category", "Product", "AddonGroup", "DiningTable", "Tab", "Order", "Payment", "CashSession", "ServiceCall", "DeliveryIntegration", "IntegrationEvent", "IntegrationProductMapping", "SmartPosTerminal", "Printer"];
const entities = Object.fromEntries(entityNames.map((name) => [name, entityApi(name)]));

export const mesaApi = {
  entities,
  stock: {
    adjust: async (input) => {
      const response = await request("/api/stock/adjust", { method: "POST", body: JSON.stringify(input) });
      return response;
    },
  },
  auth: {
    hasToken: () => typeof window !== "undefined" && window.localStorage.getItem(SESSION_MARKER) === "1",
    async me() { return request("/api/auth/me"); },
    async loginWithEmailPassword(email, password) {
      const result = await request("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      if (!result?.mfa_required) window.localStorage.setItem(SESSION_MARKER, "1");
      return result;
    },
    async verifyMfa(code) {
      const result = await request("/api/auth/mfa-verify", { method: "POST", body: JSON.stringify({ code }) });
      window.localStorage.setItem(SESSION_MARKER, "1");
      return result;
    },
    async changePassword(newPassword) {
      return request("/api/auth/change-password", { method: "POST", body: JSON.stringify({ newPassword }) });
    },
    async register({ email, password, full_name }) {
      const result = await request("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password, full_name }) });
      window.localStorage.setItem(SESSION_MARKER, "1");
      return result;
    },
    setToken: () => window.localStorage.setItem(SESSION_MARKER, "1"),
    async logout() {
      window.localStorage.removeItem(SESSION_MARKER);
      await request("/api/auth/logout", { method: "POST" }).catch(() => {});
      window.location.assign("/");
    },
    redirectToLogin(returnTo) { window.location.assign(`/login?returnTo=${encodeURIComponent(returnTo || window.location.pathname)}`); },
    async resetPasswordRequest(email) { return request("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }); },
    async resetPassword({ resetToken, newPassword }) { return request("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ resetToken, newPassword }) }); },
    async loginWithProvider() { throw new Error("Login social ainda não está configurado neste servidor."); },
  },
};

