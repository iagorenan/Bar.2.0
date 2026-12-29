import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireTenantAccess } from "@/lib/server/entitlements";
import { authorize } from "@/lib/server/authorization";

const bridgeUrl = () => process.env.PRINT_BRIDGE_URL || "";
const bridgeToken = () => process.env.PRINT_BRIDGE_TOKEN || "";

const failPerm = (message) => Object.assign(new Error(message), { status: 403 });
const failBad = (message) => Object.assign(new Error(message), { status: 400 });

const contextFor = async (service, userId, permission) => {
  const me = await service.entities.User.get(userId);
  if (!me) throw failPerm("Usuário não encontrado.");
  await requireTenantAccess(service, me, "pos");
  if (me.role !== "admin" && !["CLIENT_OWNER", "CLIENT_ADMIN", "MANAGER"].includes(me.staff_role)) throw failPerm("Sem permissão para gerenciar impressoras.");
  if (!me.organization_id || !me.establishment_id) throw failPerm("Conta sem estabelecimento vinculado.");
  if (permission) await authorize(service, me, permission);
  return me;
};

export const listPrinters = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const service = context.getDatabase();
    const me = await contextFor(service, context.user.id, "settings.printers.view");
    const printers = await service.entities.Printer.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id }, { sort: "name" });
    return printers;
  });

export const createPrinter = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    name: z.string().trim().min(1).max(80),
    sector: z.enum(["kitchen", "bar", "cashier", "receipt", "general"]).default("general"),
    connection_type: z.enum(["network", "usb", "browser"]).default("browser"),
    ip_address: z.string().trim().max(45).optional().or(z.literal("")),
    port: z.number().int().min(1).max(65535).default(9100),
    paper_width: z.enum(["58", "80"]).default("80"),
    active: z.boolean().default(true),
    auto_print: z.boolean().default(false),
    categories: z.array(z.string().max(64)).max(50).default([]),
  }))
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await contextFor(service, context.user.id, "settings.printers.update");
    const existing = await service.entities.Printer.filter({ organization_id: me.organization_id, establishment_id: me.establishment_id, name: data.name }, { limit: 1 });
    if (existing.length) throw failBad("Já existe uma impressora com este nome.");
    if (data.connection_type === "network" && !data.ip_address) throw failBad("Informe o endereço IP para impressora de rede.");
    return service.entities.Printer.create({
      organization_id: me.organization_id,
      establishment_id: me.establishment_id,
      name: data.name,
      sector: data.sector,
      connection_type: data.connection_type,
      ip_address: data.ip_address || "",
      port: data.port,
      paper_width: data.paper_width,
      active: data.active,
      auto_print: data.auto_print,
      categories: data.categories,
      created_by: me.id,
      last_test_at: null,
      last_test_result: null,
    });
  });

export const updatePrinter = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    printerId: z.string().min(1).max(64),
    name: z.string().trim().min(1).max(80).optional(),
    sector: z.enum(["kitchen", "bar", "cashier", "receipt", "general"]).optional(),
    connection_type: z.enum(["network", "usb", "browser"]).optional(),
    ip_address: z.string().trim().max(45).optional().or(z.literal("")),
    port: z.number().int().min(1).max(65535).optional(),
    paper_width: z.enum(["58", "80"]).optional(),
    active: z.boolean().optional(),
    auto_print: z.boolean().optional(),
    categories: z.array(z.string().max(64)).max(50).optional(),
  }))
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await contextFor(service, context.user.id, "settings.printers.update");
    const printer = await service.entities.Printer.get(data.printerId);
    if (!printer || printer.organization_id !== me.organization_id || printer.establishment_id !== me.establishment_id) throw failBad("Impressora não encontrada.");
    const { printerId, ...patch } = data;
    if (Object.keys(patch).length === 0) return printer;
    if (patch.connection_type === "network" && !patch.ip_address && !printer.ip_address) throw failBad("Informe o endereço IP para impressora de rede.");
    return service.entities.Printer.update(printerId, patch);
  });

export const deletePrinter = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ printerId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await contextFor(service, context.user.id, "settings.printers.update");
    const printer = await service.entities.Printer.get(data.printerId);
    if (!printer || printer.organization_id !== me.organization_id || printer.establishment_id !== me.establishment_id) throw failBad("Impressora não encontrada.");
    return service.entities.Printer.delete(data.printerId);
  });

export const submitPrintJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ printerId: z.string().min(1).max(64), jobId: z.string().min(1).max(120), contentBase64: z.string().min(4).max(1024 * 1024) }))
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await contextFor(service, context.user.id, "settings.printers.update");
    const printer = await service.entities.Printer.get(data.printerId);
    if (!printer || printer.organization_id !== me.organization_id || printer.establishment_id !== me.establishment_id || !printer.active) throw failBad("Impressora não encontrada ou inativa.");
    if (printer.connection_type !== "network") throw failBad("O Print Bridge atual suporta apenas impressoras de rede.");
    const url = bridgeUrl();
    const token = bridgeToken();
    if (!url || !token) throw Object.assign(new Error("Print Bridge não configurado no servidor."), { status: 503 });
    const response = await fetch(`${url.replace(/\/$/, "")}/print`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ jobId: data.jobId, printer: { type: "network", host: printer.ip_address, port: Number(printer.port || 9100) }, contentBase64: data.contentBase64 }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || "Falha ao enviar impressão."), { status: response.status >= 500 ? 502 : response.status });
    return result;
  });

export const testPrinter = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ printerId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const service = context.getDatabase();
    const me = await contextFor(service, context.user.id, "settings.printers.update");
    const printer = await service.entities.Printer.get(data.printerId);
    if (!printer || printer.organization_id !== me.organization_id || printer.establishment_id !== me.establishment_id) throw failBad("Impressora não encontrada.");
    const now = new Date().toISOString();
    let result = "Modo navegador: use a impressão do sistema operacional.";
    if (printer.connection_type === "network") {
      const contentBase64 = Buffer.from("MesaOS\nTeste de impressao\n\n").toString("base64");
      const url = bridgeUrl();
      const token = bridgeToken();
      if (url && token) {
        const response = await fetch(`${url.replace(/\/$/, "")}/print`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ jobId: `test-${printer.id}-${Date.now()}`, printer: { type: "network", host: printer.ip_address, port: Number(printer.port || 9100) }, contentBase64 }) });
        const bridgeResult = await response.json().catch(() => ({}));
        if (!response.ok) throw Object.assign(new Error(bridgeResult.error || "Falha no Print Bridge."), { status: 502 });
        result = "Trabalho de teste enviado ao Print Bridge.";
      } else result = `Impressora de rede ${printer.ip_address}:${printer.port} registrada. Configure PRINT_BRIDGE_URL e PRINT_BRIDGE_TOKEN para testar o envio.`;
    } else if (printer.connection_type === "usb") result = "Impressora USB registrada. O Print Bridge atual suporta impressoras de rede; USB exige agente nativo.";
    await service.entities.Printer.update(printer.id, { last_test_at: now, last_test_result: result });
    return { ok: true, result, tested_at: now };
  });
