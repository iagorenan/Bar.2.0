import { brl, methodLabel } from "@/lib/format";

export function printReceipt({ establishment, order, method, lines }) {
  const printWindow = window.open("", "_blank", "width=420,height=640");
  if (!printWindow) return;

  const items = (lines || [])
    .map((line) => `<tr><td>${line.quantity}x ${line.name}</td><td style="text-align:right">${brl(line.lineTotalCents || line.unitCents * line.quantity)}</td></tr>`)
    .join("");

  printWindow.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Comprovante ${order.code}</title>
<style>
  body { font-family: ui-monospace, monospace; width: 280px; margin: 12px auto; color: #111; }
  h1 { font-size: 16px; margin: 0 0 4px; }
  p, table { font-size: 12px; margin: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  td { padding: 3px 0; vertical-align: top; }
  .total { margin-top: 10px; font-weight: 700; display: flex; justify-content: space-between; }
  hr { border: 0; border-top: 1px dashed #999; margin: 8px 0; }
</style></head><body>
  <h1>${establishment?.name || "MesaOS"}</h1>
  <p>Comprovante ${order.code}</p>
  <p>${new Date().toLocaleString("pt-BR")}</p>
  <hr>
  <table>${items}</table>
  <div class="total"><span>Total</span><span>${brl(order.totalCents)}</span></div>
  <p style="margin-top:8px">Pagamento: ${methodLabel(method)}</p>
  <hr>
  <p>Obrigado pela preferência.</p>
  <script>window.onload = () => { window.print(); };</script>
</body></html>`);
  printWindow.document.close();
}
