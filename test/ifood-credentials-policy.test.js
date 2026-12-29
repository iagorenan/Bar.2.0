import { afterEach, describe, expect, it, vi } from "vitest";
import { getIfoodToken, ifoodIsConfigured, verifyIfoodSignature } from "../src/lib/server/ifood-api.server.js";

describe("iFood credential scope", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("does not use server-wide credentials for a store without its own credentials", async () => {
    vi.stubEnv("IFOOD_CLIENT_ID", "legacy-global-id");
    vi.stubEnv("IFOOD_CLIENT_SECRET", "legacy-global-secret");
    expect(ifoodIsConfigured()).toBe(false);
    await expect(getIfoodToken()).rejects.toMatchObject({ status: 503 });
    expect(verifyIfoodSignature(Buffer.from("{}"), "0".repeat(64))).toBe(false);
  });
});
