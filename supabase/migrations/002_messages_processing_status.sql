-- Track async inbound processing so after() failures are not silent drops.

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS processing_status text NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received', 'processed', 'failed')),
  ADD COLUMN IF NOT EXISTS processing_error text;

CREATE INDEX IF NOT EXISTS messages_processing_status_idx
  ON messages (processing_status)
  WHERE direction = 'in';
