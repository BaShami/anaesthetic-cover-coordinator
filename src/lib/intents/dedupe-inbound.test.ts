import { beforeEach, describe, expect, it, vi } from "vitest";

function thenableResult(error: unknown = null) {
  const result = { data: null, error };
  const chain: Record<string, unknown> = {};
  const proxy: unknown = new Proxy(chain, {
    get(_target, prop) {
      if (prop === "then") {
        return (
          resolve: (v: unknown) => unknown,
          reject?: (e: unknown) => unknown,
        ) => Promise.resolve(result).then(resolve, reject);
      }
      return () => proxy;
    },
  });
  return proxy;
}

const updateFactory = vi.fn(() => thenableResult(null));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: () => updateFactory(),
    }),
  }),
}));

import {
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";

describe("markInboundProcessed / markInboundFailed Supabase errors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateFactory.mockImplementation(() => thenableResult(null));
  });

  it("throws when markInboundProcessed update returns an error", async () => {
    updateFactory.mockImplementation(() =>
      thenableResult({ message: "update failed" }),
    );
    await expect(markInboundProcessed("msg-1")).rejects.toMatchObject({
      message: "update failed",
    });
  });

  it("throws when markInboundFailed update returns an error", async () => {
    updateFactory.mockImplementation(() =>
      thenableResult({ message: "failed write" }),
    );
    await expect(
      markInboundFailed("msg-2", new Error("upstream")),
    ).rejects.toMatchObject({
      message: "failed write",
    });
  });

  it("resolves when update succeeds", async () => {
    await expect(markInboundProcessed("msg-ok")).resolves.toBeUndefined();
  });
});
