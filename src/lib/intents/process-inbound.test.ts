import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DateTime } from "luxon";
import { NoObjectGeneratedError, TypeValidationError } from "ai";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

vi.mock("@/lib/intents/handlers", () => ({
  routeInbound: vi.fn(),
}));

vi.mock("@/lib/intents/dedupe-inbound", () => ({
  markInboundFailed: vi.fn(),
  markInboundProcessed: vi.fn(),
}));

vi.mock("@/lib/make/outbound", () => ({
  sendWhatsApp: vi.fn(),
}));

import { routeInbound } from "@/lib/intents/handlers";
import {
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";
import { sendWhatsApp } from "@/lib/make/outbound";
import {
  availabilityParseClarification,
  inboundFailureReply,
  isStructuredAiGenerationError,
  processInboundMessage,
  systemFailureReply,
  UnparseableAvailabilityError,
} from "@/lib/intents/process-inbound";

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
  messageId: "wamid.test",
  type: "text",
  text: "Busy sometime Thursday",
  interactiveReplyId: null,
  timestamp: "2026-11-28T08:00:00Z",
};

describe("processInboundMessage failure reply copy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.COORDINATOR_CONTACT;
  });

  afterEach(() => {
    delete process.env.COORDINATOR_CONTACT;
  });

  it("builds clarification examples from next Thu/Fri in Africa/Johannesburg", () => {
    // Saturday 28 Nov 2026 SAST → next Thu 3 Dec, Fri 4 Dec
    const from = DateTime.fromObject(
      { year: 2026, month: 11, day: 28, hour: 12 },
      { zone: "Africa/Johannesburg" },
    );
    const text = availabilityParseClarification(from);
    expect(text).toContain('"Busy Thu 3 Dec 07:00–13:00"');
    expect(text).toContain('"Off all day Fri 4 Dec"');
    expect(text).not.toContain("Thu 4 Dec");
    expect(text).not.toContain("Fri 5 Dec");
  });

  it("detects structured AI generation errors but only clarifies for UnparseableAvailabilityError", () => {
    const noObject = new NoObjectGeneratedError({
      message: "No object generated",
      text: "{bad",
      response: {
        id: "resp",
        timestamp: new Date(),
        modelId: "mock",
        headers: undefined,
      },
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      },
      finishReason: "stop",
    });
    const typeErr = new TypeValidationError({
      value: { starts_at: "nope" },
      cause: new Error("invalid"),
    });
    const unparseable = new UnparseableAvailabilityError(typeErr);

    expect(isStructuredAiGenerationError(noObject)).toBe(true);
    expect(isStructuredAiGenerationError(typeErr)).toBe(true);
    expect(isStructuredAiGenerationError(new Error("boom"))).toBe(false);

    expect(inboundFailureReply(noObject)).toBe(systemFailureReply());
    expect(inboundFailureReply(typeErr)).toBe(systemFailureReply());
    expect(inboundFailureReply(new Error("boom"))).toBe(systemFailureReply());
    expect(inboundFailureReply(unparseable)).toBe(
      availabilityParseClarification(),
    );
  });

  it("sends clarification copy only when availability was unparseable", async () => {
    const cause = new TypeValidationError({
      value: { starts_at: "Thursday afternoon" },
      cause: new Error("Invalid ISO datetime"),
    });
    const err = new UnparseableAvailabilityError(cause);
    vi.mocked(routeInbound).mockRejectedValue(err);

    await processInboundMessage(payload, doctor, "msg-row-1");

    expect(markInboundProcessed).not.toHaveBeenCalled();
    expect(markInboundFailed).toHaveBeenCalledWith("msg-row-1", err);
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: availabilityParseClarification(),
      doctorId: doctor.id,
    });
    expect(vi.mocked(sendWhatsApp).mock.calls[0][0].text).toContain(
      "times you're NOT available",
    );
  });

  it("sends system-failure copy with COORDINATOR_CONTACT when classifier/AI call fails", async () => {
    process.env.COORDINATOR_CONTACT = "Tim on +27820001111";
    const err = new NoObjectGeneratedError({
      message: "No object generated.",
      text: "not-json",
      response: {
        id: "resp",
        timestamp: new Date(),
        modelId: "mock-model",
        headers: undefined,
      },
      usage: {
        inputTokens: 10,
        outputTokens: 5,
        totalTokens: 15,
      },
      finishReason: "stop",
    });
    vi.mocked(routeInbound).mockRejectedValue(err);

    await processInboundMessage(payload, doctor, "msg-row-sys");

    expect(markInboundFailed).toHaveBeenCalledWith("msg-row-sys", err);
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: systemFailureReply(),
      doctorId: doctor.id,
    });
    const text = vi.mocked(sendWhatsApp).mock.calls[0][0].text;
    expect(text).toContain("something went wrong on our side");
    expect(text).toContain("message Tim on +27820001111");
    expect(text).not.toContain("times you're NOT available");
  });

  it("marks processed when routeInbound succeeds", async () => {
    vi.mocked(routeInbound).mockResolvedValue(undefined);

    await processInboundMessage(payload, doctor, "msg-row-ok");

    expect(markInboundProcessed).toHaveBeenCalledWith("msg-row-ok");
    expect(markInboundFailed).not.toHaveBeenCalled();
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });

  it("when markInboundProcessed fails after successful save, logs ERROR and does not send wasn't-saved", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(routeInbound).mockResolvedValue(undefined);
    vi.mocked(markInboundProcessed).mockRejectedValue(
      new Error("status update failed"),
    );

    await processInboundMessage(payload, doctor, "msg-row-mark-fail");

    expect(markInboundProcessed).toHaveBeenCalledWith("msg-row-mark-fail");
    expect(markInboundFailed).not.toHaveBeenCalled();
    expect(sendWhatsApp).not.toHaveBeenCalled();

    const payloads = errorSpy.mock.calls.map((c) => {
      try {
        return JSON.parse(String(c[0]));
      } catch {
        return null;
      }
    });
    expect(
      payloads.some(
        (p) =>
          p?.event === "inbound_mark_processed_failed" && p?.level === "ERROR",
      ),
    ).toBe(true);

    errorSpy.mockRestore();
  });
});
