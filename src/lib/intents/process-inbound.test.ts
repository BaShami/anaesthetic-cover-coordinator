import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  AVAILABILITY_PARSE_CLARIFICATION,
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

    // Classifier / raw AI generation failures → system copy, not clarification
    expect(inboundFailureReply(noObject)).toBe(systemFailureReply());
    expect(inboundFailureReply(typeErr)).toBe(systemFailureReply());
    expect(inboundFailureReply(new Error("boom"))).toBe(systemFailureReply());

    // Only tagged unparseable availability → clarification copy
    expect(inboundFailureReply(unparseable)).toBe(
      AVAILABILITY_PARSE_CLARIFICATION,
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
      text: AVAILABILITY_PARSE_CLARIFICATION,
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

  it("falls back to 'the coordinator' when COORDINATOR_CONTACT is unset", () => {
    expect(systemFailureReply()).toContain("message the coordinator.");
  });

  it("marks processed when routeInbound succeeds", async () => {
    vi.mocked(routeInbound).mockResolvedValue(undefined);

    await processInboundMessage(payload, doctor, "msg-row-ok");

    expect(markInboundProcessed).toHaveBeenCalledWith("msg-row-ok");
    expect(markInboundFailed).not.toHaveBeenCalled();
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });
});
