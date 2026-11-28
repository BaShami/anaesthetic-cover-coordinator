import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  systemFailureReply,
  warnIfCoordinatorContactUnset,
} from "@/lib/config/coordinator-contact";

describe("COORDINATOR_CONTACT failure reply + startup warning", () => {
  beforeEach(() => {
    delete process.env.COORDINATOR_CONTACT;
  });

  afterEach(() => {
    delete process.env.COORDINATOR_CONTACT;
  });

  it("uses cover-coordinator fallback wording when COORDINATOR_CONTACT is blank or unset", () => {
    expect(systemFailureReply()).toBe(
      "Sorry, something went wrong on our side and your message wasn't saved. Please try again in 10 minutes. If it still fails, contact the cover coordinator directly.",
    );
    expect(systemFailureReply()).not.toMatch(/message\s+\./);

    process.env.COORDINATOR_CONTACT = "   ";
    expect(systemFailureReply()).toBe(
      "Sorry, something went wrong on our side and your message wasn't saved. Please try again in 10 minutes. If it still fails, contact the cover coordinator directly.",
    );
  });

  it("includes the configured contact when COORDINATOR_CONTACT is set", () => {
    process.env.COORDINATOR_CONTACT = "Tim on +27820001111";
    expect(systemFailureReply()).toBe(
      "Sorry, something went wrong on our side and your message wasn't saved. Please try again in 10 minutes. If it still fails, message Tim on +27820001111.",
    );
  });

  it("logs a WARNING when COORDINATOR_CONTACT is unset (startup check does not refuse)", () => {
    const warn = vi.fn();
    warnIfCoordinatorContactUnset({ warn });
    expect(warn).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(warn.mock.calls[0][0]));
    expect(payload.level).toBe("WARNING");
    expect(payload.event).toBe("coordinator_contact_unset");

    process.env.COORDINATOR_CONTACT = "+27821112222";
    warn.mockClear();
    warnIfCoordinatorContactUnset({ warn });
    expect(warn).not.toHaveBeenCalled();
  });
});
