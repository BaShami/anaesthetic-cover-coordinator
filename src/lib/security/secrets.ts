import { timingSafeEqual } from "crypto";

/**
 * Read a secret env var and trim surrounding whitespace.
 * Returns undefined when unset or empty after trim (fail closed).
 */
export function trimmedEnvSecret(
  name: string,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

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
