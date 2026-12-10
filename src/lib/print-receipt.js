import { brl, methodLabel } from "@/lib/format";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character]));

export function printReceipt({ establishment, order, method, lines }) {
  const items = (lines || [])
    .map((line) => `<tr><td>${escapeHtml(line.quantity)}x ${escapeHtml(line.name)}</td><td style="text-align:right">${escapeHtml(brl(line.lineTotalCents || line.unitCents * line.quantity))}</td></tr>`)
    .join("");
  const frame = document.createElement("iframe");
  frame.setAttribute("title", `Comprovante ${order?.code || ""}`);
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Comprovante ${escapeHtml(order?.code || "")}</title><style>body{font-family:ui-monospace,monospace;width:280px;margin:12px auto;color:#111}h1{font-size:16px;margin:0 0 4px}p,table{font-size:12px;margin:0}table{width:100%;border-collapse:collapse;margin-top:10px}td{padding:3px 0;vertical-align:top}.total{margin-top:10px;font-weight:700;display:flex;justify-content:space-between}hr{border:0;border-top:1px dashed #999;margin:8px 0}</style></head><body><h1>${escapeHtml(establishment?.name || "MesaOS")}</h1><p>Comprovante ${escapeHtml(order?.code || "")}</p><p>${new Date().toLocaleString("pt-BR")}</p><hr><table>${items}</table><div class="total"><span>Total</span><span>${escapeHtml(brl(order?.totalCents || 0))}</span></div><p style="margin-top:8px">Pagamento: ${escapeHtml(methodLabel(method))}</p><hr><p>Obrigado pela preferência.</p></body></html>`);
  doc.close();
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  };
}
