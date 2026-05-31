/**
 * Offline verification of seed overlap logic (no DB required).
 * Ensures exactly 3 doctors are free for the demo Ortho slot.
 */
const REQUEST = {
  starts_at: "2026-06-02T05:00:00Z",
  duration_min: 300,
};

const DOCTORS = [
  "a1000001-0001-4001-8001-000000000001", // Dlamini
  "a1000001-0001-4001-8001-000000000002", // van Wyk
  "a1000001-0001-4001-8001-000000000003", // Naidoo
  "a1000001-0001-4001-8001-000000000004", // Molefe - blocked
  "a1000001-0001-4001-8001-000000000005", // Botha - blocked
  "a1000001-0001-4001-8001-000000000006", // Hassan - blocked
];

const BLOCKS = [
  { doctor_id: "a1000001-0001-4001-8001-000000000004", starts_at: "2026-06-02T05:00:00Z", ends_at: "2026-06-02T10:00:00Z" },
  { doctor_id: "a1000001-0001-4001-8001-000000000006", starts_at: "2026-06-02T05:00:00Z", ends_at: "2026-06-02T10:00:00Z" },
  { doctor_id: "a1000001-0001-4001-8001-000000000005", starts_at: "2026-06-02T05:00:00Z", ends_at: "2026-06-02T10:00:00Z" },
];

function slotEnd(start, durationMin) {
  return new Date(new Date(start).getTime() + durationMin * 60000).toISOString();
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

const end = slotEnd(REQUEST.starts_at, REQUEST.duration_min);
const busy = new Set();

for (const b of BLOCKS) {
  if (overlaps(b.starts_at, b.ends_at, REQUEST.starts_at, end)) {
    busy.add(b.doctor_id);
  }
}

const free = DOCTORS.filter((id) => !busy.has(id));
console.log(`Free doctors: ${free.length} (expected 3)`);
if (free.length !== 3) {
  console.error("FAIL");
  process.exit(1);
}
console.log("OK — seed yields 3 free candidates for acceptance criterion #2");
