export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "edge") {
    return;
  }

  const { warnIfCoordinatorContactUnset } = await import(
    "@/lib/config/coordinator-contact"
  );
  warnIfCoordinatorContactUnset();
}
