import { describe, expect, it } from "vitest";
import { isAllowedPrintTarget, parsePrintAllowlist } from "../scripts/print-bridge-policy.js";

describe("Print Bridge destination policy", () => {
  it("allows only explicitly configured printer IPs and ports", () => {
    const policy = parsePrintAllowlist("192.168.1.100,10.0.0.8", "9100,9101");
    expect(isAllowedPrintTarget("192.168.1.100", 9100, policy)).toBe(true);
    expect(isAllowedPrintTarget("192.168.1.101", 9100, policy)).toBe(false);
    expect(isAllowedPrintTarget("192.168.1.100", 3306, policy)).toBe(false);
    expect(isAllowedPrintTarget("localhost", 9100, policy)).toBe(false);
  });

  it("denies all targets when the allowlist is empty", () => {
    expect(isAllowedPrintTarget("127.0.0.1", 9100, parsePrintAllowlist("", "9100"))).toBe(false);
  });
});
