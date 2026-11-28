import "@testing-library/jest-dom";
import { configure } from "@testing-library/react";

configure({ asyncUtilTimeout: 10000 });

// Mock fetch for API calls in tests
global.fetch = global.fetch || (async () => ({
  ok: true,
  status: 200,
  json: async () => ({ success: true }),
  text: async () => "ok",
}));

console.log("vitest setup loaded");