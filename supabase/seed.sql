-- Demo seed: 6 Pretoria-area anaesthetists, blocks, one open Ortho list

TRUNCATE availability_blocks, assignments, messages, requests, doctors CASCADE;

INSERT INTO doctors (id, full_name, wa_number, rate_pct, home_hospitals, active) VALUES
  ('a1000001-0001-4001-8001-000000000001', 'Dr Nomsa Dlamini', '+27821000001', 100, ARRAY['Netcare Pretoria East', 'Life Groenkloof'], true),
  ('a1000001-0001-4001-8001-000000000002', 'Dr Johan van Wyk', '+27821000002', 95, ARRAY['Netcare Pretoria East', 'Mediclinic Kloof'], true),
  ('a1000001-0001-4001-8001-000000000003', 'Dr Priya Naidoo', '+27821000003', 105, ARRAY['Life Groenkloof', 'Mediclinic Kloof'], true),
  ('a1000001-0001-4001-8001-000000000004', 'Dr Thabo Molefe', '+27821000004', 90, ARRAY['Netcare Pretoria East'], true),
  ('a1000001-0001-4001-8001-000000000005', 'Dr Sarah Botha', '+27821000005', 110, ARRAY['Mediclinic Kloof', 'Life Groenkloof'], true),
  ('a1000001-0001-4001-8001-000000000006', 'Dr Ahmed Hassan', '+27821000006', 98, ARRAY['Netcare Pretoria East', 'Life Groenkloof', 'Mediclinic Kloof'], true);

-- Open Ortho list: next Tuesday 07:00–12:00 SAST (adjust in app if needed)
-- Using a fixed UTC slot: 2026-06-02 05:00 UTC = 07:00 SAST
INSERT INTO requests (id, hospital, specialty, surgeon, starts_at, duration_min, status) VALUES
  ('b2000002-0002-4002-8002-000000000001', 'Netcare Pretoria East', 'Orthopaedics', 'Dr Ferreira', '2026-06-02T05:00:00Z', 300, 'open');

-- Block Dr Molefe and Dr Hassan for that morning (not free)
INSERT INTO availability_blocks (doctor_id, starts_at, ends_at, kind, source, confirmed, raw_text) VALUES
  ('a1000001-0001-4001-8001-000000000004', '2026-06-02T05:00:00Z', '2026-06-02T10:00:00Z', 'blocked', 'text', true, 'Busy Tuesday morning'),
  ('a1000001-0001-4001-8001-000000000006', '2026-06-02T05:00:00Z', '2026-06-02T10:00:00Z', 'blocked', 'voice', true, 'Unavailable Tuesday AM');

-- Other sample blocks (different days)
INSERT INTO availability_blocks (doctor_id, starts_at, ends_at, kind, source, confirmed, raw_text) VALUES
  ('a1000001-0001-4001-8001-000000000001', '2026-06-03T12:00:00Z', '2026-06-03T14:00:00Z', 'blocked', 'admin', true, 'Admin block'),
  ('a1000001-0001-4001-8001-000000000002', '2026-06-04T08:00:00Z', '2026-06-04T09:00:00Z', 'blocked', 'text', true, 'Thu 10-11 SAST'),
  ('a1000001-0001-4001-8001-000000000003', '2026-06-05T06:00:00Z', '2026-06-05T08:00:00Z', 'blocked', 'prompt', true, 'Friday morning');

-- Free for Ortho slot: Dlamini, van Wyk, Naidoo, Botha (4); blocked: Molefe, Hassan (2)
-- Plan acceptance: 3 free — seed blocks only 2 so 4 are free; optional extra block on Botha for demo of 3:
INSERT INTO availability_blocks (doctor_id, starts_at, ends_at, kind, source, confirmed, raw_text) VALUES
  ('a1000001-0001-4001-8001-000000000005', '2026-06-02T05:00:00Z', '2026-06-02T10:00:00Z', 'blocked', 'text', true, 'Tuesday list elsewhere');

-- Now free: Dlamini, van Wyk, Naidoo (3) — matches acceptance criteria
