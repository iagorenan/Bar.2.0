import { brl, methodLabel } from "@/lib/format";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character]));

export function printReceipt({ establishment, order, method, lines }) {
  const printWindow = window.open("about:blank", "_blank", "width=420,height=640");
  if (!printWindow) return;

  const items = (lines || [])
    .map((line) => `<tr><td>${escapeHtml(line.quantity)}x ${escapeHtml(line.name)}</td><td style="text-align:right">${escapeHtml(brl(line.lineTotalCents || line.unitCents * line.quantity))}</td></tr>`)
    .join("");

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>Comprovante ${escapeHtml(order.code)}</title>
<style>
  body { font-family: ui-monospace, monospace; width: 280px; margin: 12px auto; color: #111; }
  h1 { font-size: 16px; margin: 0 0 4px; }
  p, table { font-size: 12px; margin: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  td { padding: 3px 0; vertical-align: top; }
  .total { margin-top: 10px; font-weight: 700; display: flex; justify-content: space-between; }
  hr { border: 0; border-top: 1px dashed #999; margin: 8px 0; }
</style></head><body>
  <h1>${escapeHtml(establishment?.name || "MesaOS")}</h1>
  <p>Comprovante ${escapeHtml(order.code)}</p>
  <p>${new Date().toLocaleString("pt-BR")}</p>
  <hr>
  <table>${items}</table>
  <div class="total"><span>Total</span><span>${brl(order.totalCents)}</span></div>
  <p style="margin-top:8px">Pagamento: ${methodLabel(method)}</p>
  <hr>
  <p>Obrigado pela preferência.</p>
  <script>window.onload = () => { window.print(); };</script>
</body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  printWindow.location.replace(url);
  printWindow.addEventListener("beforeunload", () => URL.revokeObjectURL(url), { once: true });
}
