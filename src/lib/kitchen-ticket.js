import { brl, formatTime, sectorLabel } from "@/lib/format";

const sectorNames = {
  kitchen: "COZINHA",
  bar: "BAR",
  counter: "BALCÃO",
  other: "OUTROS",
};

export function printKitchenTicket({ order, lines, establishment, establishmentName }) {
  const printWindow = window.open("", "_blank", "width=420,height=600");
  if (!printWindow) return false;

  const items = (lines || [])
    .filter((line) => {
      const sector = line.production_sector || line.sector || "kitchen";
      return sector;
    })
    .map((line) => {
      const sector = line.production_sector || line.sector || "kitchen";
      const addons = line.addons?.length
        ? line.addons.map((a) => `+ ${a.name}`).join(", ")
        : "";
      return `<tr>
        <td class="qty">${line.quantity}x</td>
        <td class="name">${line.name}${addons ? `<br><span class="addon">${addons}</span>` : ""}</td>
        <td class="sector">${sectorNames[sector] || sector.toUpperCase()}</td>
        <td class="notes">${line.notes || ""}</td>
      </tr>`;
    })
    .join("");

  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
  const timeStr = now.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

  printWindow.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Ticket ${order.code}</title>
<style>
  @media print {
    body { margin: 0; padding: 8px; }
    .no-print { display: none !important; }
    @page { margin: 0; size: 80mm auto; }
  }
  body { font-family: ui-monospace, monospace; width: 280px; margin: 8px auto; color: #111; font-size: 12px; line-height: 1.3; }
  h1 { font-size: 16px; margin: 0 0 4px; text-align: center; }
  .meta { font-size: 11px; margin: 0 0 8px; text-align: center; }
  .code { font-size: 20px; font-weight: 700; text-align: center; margin: 4px 0; letter-spacing: 2px; }
  hr { border: 0; border-top: 1px dashed #999; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; padding: 2px 0; border-bottom: 1px solid #333; font-weight: 700; }
  td { padding: 3px 0; vertical-align: top; }
  .qty { width: 35px; text-align: center; font-weight: 700; }
  .name { font-weight: 500; }
  .addon { font-size: 10px; color: #555; margin-left: 4px; }
  .sector { width: 70px; text-align: center; font-size: 10px; text-transform: uppercase; }
  .notes { font-size: 10px; color: #555; }
  .footer { margin-top: 8px; text-align: center; font-size: 10px; color: #666; }
  .status { margin-top: 12px; padding: 8px; border: 2px dashed #999; text-align: center; font-size: 11px; }
</style></head><body>
  <h1>${establishmentName || establishment?.name || "MesaOS"}</h1>
  <p class="meta">${dateStr} ${timeStr} · ${order.channel || "POS"}</p>
  <div class="code">${order.code}</div>
  <hr>
  <table>
    <thead><tr><th class="qty">Qtd</th><th>Item</th><th class="sector">Setor</th><th>Obs</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <hr>
  <p class="footer">Pedido: ${order.table_label ? `Mesa ${order.table_label}` : order.customer_name || "Balcão"}</p>
  <div class="status">☐ INICIADO &nbsp; ☐ PRONTO &nbsp; ☐ ENTREGUE</div>
  <script>window.onload = () => { window.print(); };</script>
</body></html>`);
  printWindow.document.close();
  return true;
}

export function printKitchenTicketBySector({ order, lines, establishment, establishmentName, sector }) {
  const sectorLines = (lines || []).filter((line) => (line.production_sector || line.sector || "kitchen") === sector);
  if (sectorLines.length === 0) return false;
  return printKitchenTicket({ order, lines: sectorLines, establishment, establishmentName });
}