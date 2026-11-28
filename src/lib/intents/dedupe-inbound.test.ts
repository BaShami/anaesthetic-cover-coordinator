import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

function thenableResult(
  data: unknown = null,
  error: unknown = null,
) {
  const result = { data, error };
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
const insertFactory = vi.fn(() => thenableResult({ id: "msg-new" }));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: () => updateFactory(),
      insert: () => insertFactory(),
    }),
  }),
}));

import {
  logInboundAndDedupe,
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";

const doctor: Doctor = {
  id: "doc-1",
  full_name: "Dr Test",
  wa_number: "+27821000001",
  rate_pct: 100,
  home_hospitals: [],
  active: true,
  created_at: "2026-01-01T00:00:00Z",
};

const payload: InboundPayload = {
  from: "+27821000001",
  messageId: "wamid.retry-same",
  type: "text",
  text: "Busy Thursday 10:00",
  interactiveReplyId: null,
  timestamp: "2026-11-28T08:00:00Z",
};

describe("markInboundProcessed / markInboundFailed Supabase errors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateFactory.mockImplementation(() => thenableResult(null));
    insertFactory.mockImplementation(() => thenableResult({ id: "msg-new" }));
  });

  it("throws when markInboundProcessed update returns an error", async () => {
    updateFactory.mockImplementation(() =>
      thenableResult(null, { message: "update failed" }),
    );
    await expect(markInboundProcessed("msg-1")).rejects.toMatchObject({
      message: "update failed",
    });
  });

  it("throws when markInboundFailed update returns an error", async () => {
    updateFactory.mockImplementation(() =>
      thenableResult(null, { message: "failed write" }),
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

describe("logInboundAndDedupe retry idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateFactory.mockImplementation(() => thenableResult(null));
    insertFactory.mockImplementation(() => thenableResult({ id: "msg-new" }));
  });

  it("first delivery inserts and returns ok (independent of processing_status)", async () => {
    const first = await logInboundAndDedupe(payload, doctor);
    expect(first).toEqual({
      status: "ok",
      doctor,
      messageId: "msg-new",
    });
    expect(insertFactory).toHaveBeenCalledTimes(1);
  });

  it("retried delivery of the same wa_message_id returns duplicate (unique index 23505)", async () => {
    // Simulate unique violation on messages.wa_message_id — the constraint
    // does not depend on processing_status, so a retry after a successful
    // availability save (even if markInboundProcessed failed) will not
    // re-insert availability.
    insertFactory.mockImplementation(() =>
      thenableResult(null, {
        code: "23505",
        message: "duplicate key value violates unique constraint",
      }),
    );

    const retry = await logInboundAndDedupe(payload, doctor);
    expect(retry).toEqual({ status: "duplicate" });
  });

  it("two deliveries: first ok, second duplicate so availability is not inserted twice", async () => {
    insertFactory
      .mockImplementationOnce(() => thenableResult({ id: "msg-first" }))
      .mockImplementationOnce(() =>
        thenableResult(null, {
          code: "23505",
          message: "duplicate key value violates unique constraint",
        }),
      );

    const first = await logInboundAndDedupe(payload, doctor);
    const second = await logInboundAndDedupe(payload, doctor);

    expect(first).toEqual({
      status: "ok",
      doctor,
      messageId: "msg-first",
    });
    expect(second).toEqual({ status: "duplicate" });
    expect(insertFactory).toHaveBeenCalledTimes(2);
  });
});
