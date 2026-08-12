export type CheckType = "http" | "tcp" | "dns" | "tls";
export type IncidentStatus = "open" | "resolved";
export type OpenAIModelStatus =
  | "healthy"
  | "slow"
  | "rate_limited"
  | "auth_error"
  | "model_unavailable"
  | "service_error"
  | "timeout"
  | "invalid_response"
  | "network_error"
  | "disabled"
  | "pending";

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
  notification_enabled: boolean;
  recovery_notification_enabled: boolean;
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
  rule_id: string;
  resource_type: string;
  resource_id: string;
  node_uuid: string;
  title: string;
  message: string;
  severity: string;
  status: IncidentStatus;
  first_seen_at: string;
  last_seen_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string;
  muted_at: string | null;
  muted_until: string | null;
  muted_by: string;
  mute_mode: "" | "until_recovery" | "until_time";
  resolved_at: string | null;
  occurrence_count: number;
  notification_count: number;
  last_notified_at: string | null;
  notification_sent: boolean;
  suppressed: boolean;
}

export type IncidentEventType = "opened" | "notification_sent" | "acknowledged" | "muted" | "unmuted" | "resolved";

export interface IncidentEvent {
  id: number;
  incident_id: number;
  type: IncidentEventType;
  actor_uuid: string;
  message: string;
  created_at: string;
}

export interface IncidentDetail {
  incident: Incident;
  events: IncidentEvent[];
}

export interface IncidentSummary {
  open: number;
  critical: number;
  warning: number;
  info: number;
  last_resolved_at: string | null;
  by_source?: Record<string, number>;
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

export interface OpenAICheck {
  id: number;
  model: string;
  enabled: boolean;
  status: OpenAIModelStatus;
  success: boolean;
  latency_ms: number;
  message: string;
  last_checked_at: string | null;
  last_http_status: number;
}

export interface OpenAIRelay {
  id: number;
  name: string;
  base_url: string;
  api_key_configured: boolean;
  interval_seconds: number;
  timeout_seconds: number;
  latency_threshold_ms: number;
  failure_threshold: number;
  recovery_threshold: number;
  cooldown_seconds: number;
  notification_enabled: boolean;
  recovery_notification_enabled: boolean;
  enabled: boolean;
  checks: OpenAICheck[];
}

export interface OpenAIRelayInput {
  name: string;
  base_url: string;
  api_key: string;
  models: string[];
  interval_seconds: number;
  timeout_seconds: number;
  latency_threshold_ms: number;
  failure_threshold: number;
  recovery_threshold: number;
  cooldown_seconds: number;
  notification_enabled: boolean;
  recovery_notification_enabled: boolean;
  enabled: boolean;
}

export interface OpenAIResult {
  checked_at: string;
  status: OpenAIModelStatus;
  success: boolean;
  latency_ms: number;
  http_status: number;
}

export interface OpenAIModelStatusView extends OpenAICheck {
  availability_24h: number | null;
  availability_7d: number | null;
  p95_latency_24h: number | null;
  samples_24h: number;
  samples_7d: number;
  recent_results: OpenAIResult[];
}

export interface OpenAIRelayStatus {
  id: number;
  name: string;
  enabled: boolean;
  models: OpenAIModelStatusView[];
}

export interface OpenAIStatusResponse {
  generated_at: string;
  relays: OpenAIRelayStatus[];
}
