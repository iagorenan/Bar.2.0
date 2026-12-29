import net from "node:net";

export const MAX_PENDING_PRINT_JOBS = 25;
export const MAX_RETAINED_PRINT_JOBS = 500;
export const PRINT_JOB_TTL_MS = 60 * 60 * 1000;

export function parsePrintAllowlist(hosts = "", ports = "9100") {
  const allowedHosts = new Set(String(hosts).split(",").map((host) => host.trim().toLowerCase()).filter((host) => host && net.isIP(host)));
  const allowedPorts = new Set(String(ports).split(",").map((port) => Number(port.trim())).filter((port) => Number.isInteger(port) && port >= 1 && port <= 65535));
  return { allowedHosts, allowedPorts };
}

export function isAllowedPrintTarget(host, port, { allowedHosts, allowedPorts }) {
  const normalizedHost = String(host || "").trim().toLowerCase();
  const normalizedPort = Number(port);
  return net.isIP(normalizedHost) !== 0 && allowedHosts.has(normalizedHost)
    && Number.isInteger(normalizedPort) && allowedPorts.has(normalizedPort);
}
