export type Doctor = {
  id: string;
  full_name: string;
  wa_number: string;
  rate_pct: number;
  home_hospitals: string[];
  active: boolean;
  created_at: string;
};

export type AvailabilityBlock = {
  id: string;
  doctor_id: string;
  starts_at: string;
  ends_at: string;
  kind: "blocked";
  source: "voice" | "text" | "prompt" | "admin";
  raw_text: string | null;
  proposal_id: string | null;
  confirmed: boolean;
  created_at: string;
};

export type CoverRequest = {
  id: string;
  hospital: string;
  specialty: string;
  surgeon: string;
  starts_at: string;
  duration_min: number;
  status: "open" | "assigned" | "cancelled";
  created_at: string;
};

export type Assignment = {
  id: string;
  request_id: string;
  doctor_id: string;
  status: "offered" | "confirmed" | "declined";
  approved_by: string | null;
  created_at: string;
};

export type MessageProcessingStatus = "received" | "processed" | "failed";

export type Message = {
  id: string;
  doctor_id: string | null;
  direction: "in" | "out";
  msg_type: string;
  body: string;
  wa_message_id: string | null;
  processing_status: MessageProcessingStatus;
  processing_error: string | null;
  created_at: string;
};
