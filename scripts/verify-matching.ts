/**
 * Offline check: seed should yield exactly 3 free candidates for the demo Ortho request.
 * Run: npx tsx scripts/verify-matching.ts (after DB is seeded)
 */
import { createClient } from "@supabase/supabase-js";

const REQUEST_ID = "b2000002-0002-4002-8002-000000000001";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }
  const supabase = createClient(url, key);
  const { data: request } = await supabase
    .from("requests")
    .select("*")
    .eq("id", REQUEST_ID)
    .single();
  if (!request) {
    console.error("Seed request not found — run supabase/seed.sql");
    process.exit(1);
  }
  const slotEnd = new Date(
    new Date(request.starts_at).getTime() + request.duration_min * 60_000,
  ).toISOString();

  const { data: doctors } = await supabase.from("doctors").select("*").eq("active", true);
  const { data: blocks } = await supabase
    .from("availability_blocks")
    .select("doctor_id")
    .eq("confirmed", true)
    .lt("starts_at", slotEnd)
    .gt("ends_at", request.starts_at);

  const busy = new Set((blocks ?? []).map((b) => b.doctor_id));
  const free = (doctors ?? []).filter((d) => !busy.has(d.id));
  console.log(`Free doctors for demo list: ${free.length}`);
  free.forEach((d) => console.log(`  - ${d.full_name}`));
  if (free.length !== 3) {
    console.error("Expected 3 free candidates");
    process.exit(1);
  }
  console.log("OK");
}

main();
