import { appendPrintText, createPrintDocument, printWhenReady } from "@/lib/print-document";

const sectorNames = {
  kitchen: "COZINHA",
  bar: "BAR",
  counter: "BALCÃO",
  other: "OUTROS",
};

const ticketStyles = `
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
  .addon { display: block; font-size: 10px; color: #555; margin-left: 4px; }
  .sector { width: 70px; text-align: center; font-size: 10px; text-transform: uppercase; }
  .notes { font-size: 10px; color: #555; }
  .footer { margin-top: 8px; text-align: center; font-size: 10px; color: #666; }
  .status { margin-top: 12px; padding: 8px; border: 2px dashed #999; text-align: center; font-size: 11px; }
`;

export function printKitchenTicket({ order, lines, establishment, establishmentName }) {
  const printWindow = window.open("", "_blank", "width=420,height=600");
  if (!printWindow) return false;

  printWhenReady(printWindow);
  const doc = createPrintDocument(printWindow, { title: `Ticket ${order.code}`, styles: ticketStyles });
  appendPrintText(doc, doc.body, "h1", establishmentName || establishment?.name || "MesaOS");

  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
  const timeStr = now.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  appendPrintText(doc, doc.body, "p", `${dateStr} ${timeStr} · ${order.channel || "POS"}`, "meta");
  appendPrintText(doc, doc.body, "div", order.code, "code");
  doc.body.append(doc.createElement("hr"));

  const table = doc.createElement("table");
  const head = doc.createElement("thead");
  const headerRow = doc.createElement("tr");
  [["Qtd", "qty"], ["Item", ""], ["Setor", "sector"], ["Obs", ""]]
    .forEach(([label, className]) => appendPrintText(doc, headerRow, "th", label, className));
  head.append(headerRow);

  const body = doc.createElement("tbody");
  for (const line of (lines || []).filter((item) => item.production_sector || item.sector || "kitchen")) {
    const sector = line.production_sector || line.sector || "kitchen";
    const row = doc.createElement("tr");
    appendPrintText(doc, row, "td", `${line.quantity}x`, "qty");
    const name = doc.createElement("td");
    name.className = "name";
    appendPrintText(doc, name, "span", line.name);
    for (const addon of line.addons || []) appendPrintText(doc, name, "span", `+ ${addon.name}`, "addon");
    row.append(name);
    appendPrintText(doc, row, "td", sectorNames[sector] || String(sector).toUpperCase(), "sector");
    appendPrintText(doc, row, "td", line.notes || "", "notes");
    body.append(row);
  }
  table.append(head, body);
  doc.body.append(table, doc.createElement("hr"));
  appendPrintText(doc, doc.body, "p", `Pedido: ${order.table_label ? `Mesa ${order.table_label}` : order.customer_name || "Balcão"}`, "footer");
  appendPrintText(doc, doc.body, "div", "☐ INICIADO   ☐ PRONTO   ☐ ENTREGUE", "status");
  return true;
}

export function printKitchenTicketBySector({ order, lines, establishment, establishmentName, sector }) {
  const sectorLines = (lines || []).filter((line) => (line.production_sector || line.sector || "kitchen") === sector);
  if (sectorLines.length === 0) return false;
  return printKitchenTicket({ order, lines: sectorLines, establishment, establishmentName });
}
