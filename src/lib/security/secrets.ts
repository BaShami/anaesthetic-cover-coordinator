import { timingSafeEqual } from "crypto";

/**
 * Constant-time comparison for shared secrets.
 * Returns false if either value is missing/empty or lengths differ
 * (timingSafeEqual only runs on equal-length buffers).
 */
export function secretsEqual(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!provided || !expected) {
    return false;
  }

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }

  return timingSafeEqual(a, b);
}
