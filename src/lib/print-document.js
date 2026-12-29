export function createPrintDocument(printWindow, { title, styles }) {
  const doc = printWindow.document;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><style>${styles}</style></head><body></body></html>`);
  const titleElement = doc.createElement("title");
  titleElement.textContent = String(title ?? "MesaOS");
  doc.head.append(titleElement);
  doc.close();
  return doc;
}

export function appendPrintText(doc, parent, tagName, value, className = "") {
  const element = doc.createElement(tagName);
  if (className) element.className = className;
  element.textContent = String(value ?? "");
  parent.append(element);
  return element;
}

export function printWhenReady(printWindow, { closeAfterPrint = false } = {}) {
  printWindow.addEventListener("load", () => {
    printWindow.focus();
    if (closeAfterPrint) printWindow.addEventListener("afterprint", () => printWindow.close(), { once: true });
    printWindow.print();
  }, { once: true });
}
