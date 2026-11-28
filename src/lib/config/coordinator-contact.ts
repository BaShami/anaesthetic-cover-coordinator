/** Trimmed `COORDINATOR_CONTACT`, or undefined when blank/unset. */
export function coordinatorContact(): string | undefined {
  const configured = process.env.COORDINATOR_CONTACT?.trim();
  return configured || undefined;
}

export function systemFailureReply(): string {
  const contact = coordinatorContact();
  if (contact) {
    return `Sorry, something went wrong on our side and your message wasn't saved. Please try again in 10 minutes. If it still fails, message ${contact}.`;
  }
  return "Sorry, something went wrong on our side and your message wasn't saved. Please try again in 10 minutes. If it still fails, contact the cover coordinator directly.";
}

/** Startup check: warn when COORDINATOR_CONTACT is blank/unset (do not refuse to start). */
export function warnIfCoordinatorContactUnset(
  log: Pick<Console, "warn"> = console,
): void {
  if (coordinatorContact()) {
    return;
  }
  log.warn(
    JSON.stringify({
      event: "coordinator_contact_unset",
      level: "WARNING",
      message:
        "COORDINATOR_CONTACT is blank or unset; system-failure WhatsApp replies use generic fallback wording",
    }),
  );
}
