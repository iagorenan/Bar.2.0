import "dotenv/config";
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import { isAllowedPrintTarget, MAX_PENDING_PRINT_JOBS, MAX_RETAINED_PRINT_JOBS, PRINT_JOB_TTL_MS, parsePrintAllowlist } from "./print-bridge-policy.js";

const host = process.env.PRINT_BRIDGE_HOST || "127.0.0.1";
const port = Number(process.env.PRINT_BRIDGE_PORT || 9876);
const token = process.env.PRINT_BRIDGE_TOKEN || "";
const allowedOrigin = process.env.PRINT_BRIDGE_ALLOWED_ORIGIN || "";
const maxPayloadBytes = 1024 * 1024;
const jobs = new Map();
const queue = [];
const allowedTargets = parsePrintAllowlist(process.env.PRINT_BRIDGE_ALLOWED_HOSTS, process.env.PRINT_BRIDGE_ALLOWED_PORTS);
let processing = false;

if (!token) {
  process.stderr.write("PRINT_BRIDGE_TOKEN is required.\n");
  process.exit(1);
}

const json = (response, status, body) => {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

const headers = (request) => {
  const origin = request.headers.origin;
  const value = { "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "600" };
  if (allowedOrigin && origin === allowedOrigin) value["Access-Control-Allow-Origin"] = origin;
  return value;
};

const authorized = (request) => {
  const value = request.headers.authorization || "";
  return value === `Bearer ${token}`;
};

const readBody = async (request) => {
  const contentLength = Number(request.headers["content-length"] || 0);
  if (contentLength > maxPayloadBytes) throw new Error("Payload too large");
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxPayloadBytes) throw new Error("Payload too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
};

const printNetwork = (job) => new Promise((resolve, reject) => {
  const socket = net.createConnection({ host: job.printer.host, port: job.printer.port, timeout: 5000 });
  const finish = (error) => {
    socket.destroy();
    if (error) reject(error); else resolve();
  };
  socket.once("connect", () => socket.end(Buffer.from(job.contentBase64, "base64")));
  socket.once("timeout", () => finish(new Error("Printer connection timeout")));
  socket.once("error", finish);
  socket.once("close", (hadError) => { if (!hadError) resolve(); });
});

const processQueue = async () => {
  if (processing) return;
  processing = true;
  while (queue.length) {
    const job = queue.shift();
    job.status = "processing";
    job.startedAt = new Date().toISOString();
    try {
      if (job.printer.type !== "network") throw new Error("Only network printers are supported by this bridge version");
      await printNetwork(job);
      job.status = "completed";
      job.completedAt = new Date().toISOString();
    } catch (error) {
      job.status = "failed";
      job.error = error.message;
      job.completedAt = new Date().toISOString();
    }
    job.contentBase64 = "";
    pruneJobs();
  }
  processing = false;
};

const pruneJobs = () => {
  const expiredBefore = Date.now() - PRINT_JOB_TTL_MS;
  for (const [id, job] of jobs) {
    if (job.status !== "queued" && job.status !== "processing" && Date.parse(job.createdAt) < expiredBefore) jobs.delete(id);
  }
  while (jobs.size > MAX_RETAINED_PRINT_JOBS) {
    const oldestDone = [...jobs].find(([, job]) => job.status !== "queued" && job.status !== "processing");
    if (!oldestDone) break;
    jobs.delete(oldestDone[0]);
  }
};

const cleanupTimer = setInterval(pruneJobs, 60_000);
cleanupTimer.unref();

const requestHandler = async (request, response) => {
  Object.entries(headers(request)).forEach(([key, value]) => response.setHeader(key, value));
  if (request.method === "OPTIONS") return response.writeHead(204).end();
  if (request.method === "GET" && request.url === "/health") return json(response, 200, { ok: true, service: "mesaos-print-bridge" });
  if (!authorized(request)) return json(response, 401, { error: "Unauthorized" });
  if (request.method === "GET" && request.url === "/printers") return json(response, 200, { printers: [] });
  if (request.method === "GET" && request.url.startsWith("/jobs/")) {
    const job = jobs.get(request.url.slice(6));
    return job ? json(response, 200, job) : json(response, 404, { error: "Job not found" });
  }
  if (request.method === "POST" && request.url === "/print") {
    try {
      const body = await readBody(request);
      if (typeof body.jobId !== "string" || !body.jobId.trim() || body.jobId.length > 120 || !body.contentBase64 || !body.printer?.type) return json(response, 400, { error: "A valid jobId, contentBase64 and printer.type are required" });
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body.contentBase64)) return json(response, 400, { error: "contentBase64 is invalid" });
      if (body.printer.type !== "network") return json(response, 400, { error: "Only network printers are supported" });
      if (!isAllowedPrintTarget(body.printer.host, body.printer.port, allowedTargets)) return json(response, 403, { error: "Printer destination is not allowed by the local bridge policy" });
      const contentHash = crypto.createHash("sha256").update(body.contentBase64).digest("hex");
      if (jobs.has(body.jobId)) {
        const previous = jobs.get(body.jobId);
        if (previous.contentHash !== contentHash || previous.printer.host !== body.printer.host || previous.printer.port !== Number(body.printer.port)) return json(response, 409, { error: "jobId was already used for a different print job" });
        return json(response, 200, { id: previous.id, status: previous.status });
      }
      pruneJobs();
      if (queue.length >= MAX_PENDING_PRINT_JOBS) return json(response, 429, { error: "Print queue is full; retry later" });
      const job = { id: body.jobId, printer: { type: body.printer.type, host: body.printer.host, port: Number(body.printer.port) }, status: "queued", createdAt: new Date().toISOString(), contentBase64: body.contentBase64, contentHash };
      jobs.set(job.id, job);
      queue.push(job);
      void processQueue();
      return json(response, 202, { id: job.id, status: job.status });
    } catch (error) {
      return json(response, error.message === "Payload too large" ? 413 : 400, { error: error.message });
    }
  }
  return json(response, 404, { error: "Not found" });
};

http.createServer(requestHandler).listen(port, host, () => {
  process.stdout.write(`MesaOS Print Bridge listening on http://${host}:${port}\n`);
});

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
