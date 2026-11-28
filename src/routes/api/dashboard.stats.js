import { createFileRoute } from "@tanstack/react-router";

function getStats() {
  return {
    totalOrders: 0,
    totalRevenue: 0,
    activeTables: 0,
    newCustomers: 0,
  };
}

export const Route = createFileRoute("/api/dashboard/stats")({
  server: {
    handlers: {
      GET: () => Response.json(getStats()),
    },
  },
});