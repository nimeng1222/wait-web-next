export type CheckType = "http" | "tcp" | "dns" | "tls";
export type IncidentStatus = "open" | "acknowledged" | "resolved";

export interface SyntheticCheck {
  id: number;
  name: string;
  type: CheckType;
  target: string;
  method: "GET" | "HEAD";
  expected_status: number;
  expected_value: string;
  dns_record_type: "A" | "AAAA" | "CNAME" | "TXT" | "MX";
  tls_warn_days: number;
  interval_seconds: number;
  timeout_seconds: number;
  failure_threshold: number;
  recovery_threshold: number;
  cooldown_seconds: number;
  enabled: boolean;
  consecutive_failures: number;
  consecutive_successes: number;
  last_success: boolean;
  last_latency_ms: number;
  last_message: string;
  last_checked_at: string | null;
  last_notified_at: string | null;
}

export type SyntheticCheckInput = Omit<SyntheticCheck,
  "id" | "consecutive_failures" | "consecutive_successes" | "last_success" |
  "last_latency_ms" | "last_message" | "last_checked_at" | "last_notified_at"
>;

export interface Incident {
  id: number;
  fingerprint: string;
  source_type: string;
  source_id: string;
  node_uuid: string;
  title: string;
  message: string;
  severity: string;
  status: IncidentStatus;
  first_seen_at: string;
  last_seen_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  occurrence_count: number;
}

export interface MaintenanceWindow {
  id: number;
  name: string;
  starts_at: string;
  ends_at: string;
  check_ids: string[];
  node_uuids: string[];
  enabled: boolean;
}

export type MaintenanceWindowInput = Omit<MaintenanceWindow, "id">;
