import {
  JSONParseError,
  NoObjectGeneratedError,
  TypeValidationError,
} from "ai";

/** Thrown when availability parsing cannot extract usable dates from the doctor’s message. */
export class UnparseableAvailabilityError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    const message =
      cause instanceof Error ? cause.message : "Unparseable availability message";
    super(message);
    this.name = "UnparseableAvailabilityError";
    this.cause = cause;
  }
}

export function isUnparseableAvailabilityError(
  error: unknown,
): error is UnparseableAvailabilityError {
  return error instanceof UnparseableAvailabilityError;
}

/** True when generateObject failed to produce a valid object (parse/validation). */
export function isStructuredAiGenerationError(error: unknown): boolean {
  return (
    NoObjectGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  );
}
