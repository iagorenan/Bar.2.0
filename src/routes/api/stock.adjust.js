import { createFileRoute } from "@tanstack/react-router";
import { adjustStock } from "@/lib/server/workspace";

export const Route = createFileRoute("/api/stock/adjust")({
  server: { handlers: { POST: adjustStock } },
});