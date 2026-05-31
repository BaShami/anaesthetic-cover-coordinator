-- Anaesthetic Cover Coordinator — initial schema

-- Doctors pool
CREATE TABLE doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  wa_number text NOT NULL UNIQUE,
  rate_pct int NOT NULL DEFAULT 100 CHECK (rate_pct > 0 AND rate_pct <= 200),
  home_hospitals text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Availability (busy blocks); proposal_id groups one parse batch
CREATE TABLE availability_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  kind text NOT NULL DEFAULT 'blocked' CHECK (kind = 'blocked'),
  source text NOT NULL CHECK (source IN ('voice', 'text', 'prompt', 'admin')),
  raw_text text,
  proposal_id uuid,
  confirmed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX availability_blocks_doctor_time
  ON availability_blocks (doctor_id, starts_at, ends_at)
  WHERE confirmed = true;

CREATE INDEX availability_blocks_proposal
  ON availability_blocks (doctor_id, proposal_id)
  WHERE proposal_id IS NOT NULL;

-- Theatre list requests
CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital text NOT NULL,
  specialty text NOT NULL,
  surgeon text NOT NULL,
  starts_at timestamptz NOT NULL,
  duration_min int NOT NULL CHECK (duration_min > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Assignments / offers
CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'offered' CHECK (status IN ('offered', 'confirmed', 'declined')),
  approved_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX assignments_one_confirmed_per_request
  ON assignments (request_id)
  WHERE status = 'confirmed';

CREATE INDEX assignments_doctor_status ON assignments (doctor_id, status);

-- Message audit log
CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid REFERENCES doctors(id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  msg_type text NOT NULL DEFAULT 'text',
  body text NOT NULL,
  wa_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX messages_wa_message_id_unique
  ON messages (wa_message_id)
  WHERE wa_message_id IS NOT NULL;

-- RLS
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_all_doctors" ON doctors
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "authenticated_all_availability_blocks" ON availability_blocks
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "authenticated_all_requests" ON requests
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "authenticated_all_assignments" ON assignments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "authenticated_all_messages" ON messages
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
