import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { appendPrintText, createPrintDocument } from "../src/lib/print-document.js";

describe("print document text rendering", () => {
  it("keeps hostile markup and long observations as text without changing the document", () => {
    const { window } = new JSDOM("<!doctype html><html><head></head><body></body></html>");
    const doc = createPrintDocument({ document: window.document }, { title: "Ticket <img src=x onerror=alert(1)>", styles: "body{color:#111}" });
    const payload = '<svg onload="alert(1)"><script>alert(2)</script></svg> & "special" ' + "x".repeat(12000);
    appendPrintText(doc, doc.body, "p", payload, "notes");

    expect(doc.title).toBe("Ticket <img src=x onerror=alert(1)>");
    expect(doc.querySelector("img, svg, script, [onerror], [onload]")).toBeNull();
    expect(doc.querySelector(".notes").textContent).toBe(payload);
    expect(doc.body.children).toHaveLength(1);
  });
});
