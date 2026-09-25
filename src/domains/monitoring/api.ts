import {
  asJsonRequest,
  expectArray,
  expectBoolean,
  expectNumber,
  expectRecord,
  expectString,
  requestEnvelope,
} from "@/shared/utils/http";
import type {
  Incident, IncidentStatus, MaintenanceWindow, MaintenanceWindowInput, OpenAICheck, OpenAIModelStatus,
  OpenAIModelStatusView, OpenAIRelay, OpenAIRelayInput, OpenAIResult, OpenAIStatusResponse,
  SyntheticCheck, SyntheticCheckInput, SyntheticCheckStatus, SyntheticResult,
  IncidentDetail, IncidentEvent, IncidentSummary,
} from "./types";

function nullableString(value: unknown) {
  return value === null || value === undefined ? null : expectString(value);
}

function nullableNumber(value: unknown) {
  return value === null || value === undefined ? null : expectNumber(value);
}

function optionalNumber(value: unknown) {
  return value === null || value === undefined ? 0 : expectNumber(value);
}

function optionalBoolean(value: unknown, fallback: boolean) {
  return value === null || value === undefined ? fallback : expectBoolean(value);
}

function stringArray(value: unknown) {
  if (value === null || value === undefined) return [];
  return expectArray(value).map((item) => expectString(item));
}

const acceptResponse = (value: unknown) => value;

const syntheticCheckStatuses = ["healthy", "service_error", "cert_expiring"] as const;

// Unknown statuses degrade to "" instead of throwing: the backend may add statuses
// (slow, timeout, ...) that this bundle does not know yet, and a strict parse would
// blank the whole monitoring page. Display falls back to last_success.
function parseCheckStatus(value: unknown): SyntheticCheckStatus {
  if (value === null || value === undefined) return "";
  const status = expectString(value);
  return (syntheticCheckStatuses as readonly string[]).includes(status) ? (status as SyntheticCheckStatus) : "";
}

function parseCheck(value: unknown): SyntheticCheck {
  const row = expectRecord(value);
  const type = expectString(row.type);
  const method = expectString(row.method);
  const dnsRecordType = expectString(row.dns_record_type);
  if (!["http", "tcp", "dns", "tls"].includes(type)) throw new Error("Invalid check type");
  if (!["GET", "HEAD"].includes(method)) throw new Error("Invalid HTTP method");
  if (!["A", "AAAA", "CNAME", "TXT", "MX"].includes(dnsRecordType)) throw new Error("Invalid DNS record type");
  return {
    id: expectNumber(row.id), name: expectString(row.name), type: type as SyntheticCheck["type"],
    target: expectString(row.target), method: method as SyntheticCheck["method"],
    expected_status: expectNumber(row.expected_status), expected_value: expectString(row.expected_value),
    dns_record_type: dnsRecordType as SyntheticCheck["dns_record_type"], tls_warn_days: expectNumber(row.tls_warn_days),
    interval_seconds: expectNumber(row.interval_seconds), timeout_seconds: expectNumber(row.timeout_seconds),
    failure_threshold: expectNumber(row.failure_threshold), recovery_threshold: expectNumber(row.recovery_threshold),
    cooldown_seconds: expectNumber(row.cooldown_seconds), notification_enabled: optionalBoolean(row.notification_enabled, true),
    recovery_notification_enabled: optionalBoolean(row.recovery_notification_enabled, true),
    enabled: expectBoolean(row.enabled),
    consecutive_failures: expectNumber(row.consecutive_failures), consecutive_successes: expectNumber(row.consecutive_successes),
    last_success: expectBoolean(row.last_success), last_status: parseCheckStatus(row.last_status),
    last_latency_ms: expectNumber(row.last_latency_ms),
    last_message: expectString(row.last_message), last_checked_at: nullableString(row.last_checked_at),
    last_notified_at: nullableString(row.last_notified_at),
  };
}

function parseSyntheticResult(value: unknown): SyntheticResult {
  const row = expectRecord(value);
  return {
    id: expectNumber(row.id), check_id: expectNumber(row.check_id), checked_at: expectString(row.checked_at),
    success: expectBoolean(row.success), status: parseCheckStatus(row.status), latency_ms: expectNumber(row.latency_ms),
    http_status: optionalNumber(row.http_status), message: expectString(row.message),
    certificate_ends: nullableString(row.certificate_ends),
  };
}

function parseIncident(value: unknown): Incident {
  const row = expectRecord(value);
  const status = expectString(row.status);
  if (!["open", "resolved"].includes(status)) throw new Error("Invalid incident status");
  const muteMode = expectString(row.mute_mode);
  if (!["", "until_recovery", "until_time"].includes(muteMode)) throw new Error("Invalid incident mute mode");
  return {
    id: expectNumber(row.id), fingerprint: expectString(row.fingerprint), source_type: expectString(row.source_type),
    source_id: expectString(row.source_id), rule_id: expectString(row.rule_id), resource_type: expectString(row.resource_type),
    resource_id: expectString(row.resource_id), node_uuid: expectString(row.node_uuid), title: expectString(row.title),
    message: expectString(row.message), severity: expectString(row.severity), status: status as IncidentStatus,
    first_seen_at: expectString(row.first_seen_at), last_seen_at: expectString(row.last_seen_at),
    acknowledged_at: nullableString(row.acknowledged_at), acknowledged_by: expectString(row.acknowledged_by),
    muted_at: nullableString(row.muted_at), muted_until: nullableString(row.muted_until), muted_by: expectString(row.muted_by),
    mute_mode: muteMode as Incident["mute_mode"], resolved_at: nullableString(row.resolved_at),
    occurrence_count: expectNumber(row.occurrence_count), notification_count: expectNumber(row.notification_count),
    last_notified_at: nullableString(row.last_notified_at), notification_sent: expectBoolean(row.notification_sent),
    suppressed: expectBoolean(row.suppressed),
  };
}

function parseIncidentEvent(value: unknown): IncidentEvent {
  const row = expectRecord(value);
  const type = expectString(row.type);
  // R4: "escalated" 是第二期升级链写入的事件类型；漏掉它会让整个 incident
  // 详情（时间线）解析失败。
  const valid: IncidentEvent["type"][] = ["opened", "notification_sent", "escalated", "acknowledged", "muted", "unmuted", "resolved"];
  if (!valid.includes(type as IncidentEvent["type"])) throw new Error("Invalid incident event type");
  return { id: expectNumber(row.id), incident_id: expectNumber(row.incident_id), type: type as IncidentEvent["type"], actor_uuid: expectString(row.actor_uuid), message: expectString(row.message), created_at: expectString(row.created_at) };
}

function parseIncidentDetail(value: unknown): IncidentDetail {
  const row = expectRecord(value);
  return { incident: parseIncident(row.incident), events: expectArray(row.events).map(parseIncidentEvent) };
}

function parseIncidentSummary(value: unknown): IncidentSummary {
  const row = expectRecord(value);
  const rawSources = row.by_source;
  const bySource = rawSources && typeof rawSources === "object" && !Array.isArray(rawSources)
    ? Object.fromEntries(Object.entries(rawSources).map(([key, count]) => [key, expectNumber(count)]))
    : undefined;
  return { open: expectNumber(row.open), critical: expectNumber(row.critical), warning: expectNumber(row.warning), info: expectNumber(row.info), last_resolved_at: nullableString(row.last_resolved_at), by_source: bySource };
}

function parseWindow(value: unknown): MaintenanceWindow {
  const row = expectRecord(value);
  return {
    id: expectNumber(row.id), name: expectString(row.name), starts_at: expectString(row.starts_at),
    ends_at: expectString(row.ends_at), check_ids: stringArray(row.check_ids), node_uuids: stringArray(row.node_uuids),
    enabled: expectBoolean(row.enabled),
  };
}

const openAIStatuses = [
  "healthy", "slow", "rate_limited", "auth_error", "model_unavailable", "service_error",
  "timeout", "invalid_response", "network_error", "disabled", "pending",
] as const;

function parseOpenAIStatus(value: unknown): OpenAIModelStatus {
  const status = expectString(value);
  if (!openAIStatuses.includes(status as OpenAIModelStatus)) throw new Error("Invalid OpenAI model status");
  return status as OpenAIModelStatus;
}

function parseOpenAICheck(value: unknown): OpenAICheck {
  const row = expectRecord(value);
  return {
    id: expectNumber(row.id), model: expectString(row.model), enabled: expectBoolean(row.enabled),
    status: parseOpenAIStatus(row.status), success: expectBoolean(row.success), latency_ms: expectNumber(row.latency_ms),
    message: expectString(row.message), last_checked_at: nullableString(row.last_checked_at),
    last_http_status: optionalNumber(row.last_http_status),
  };
}

function parseOpenAIRelay(value: unknown): OpenAIRelay {
  const row = expectRecord(value);
  return {
    id: expectNumber(row.id), name: expectString(row.name), base_url: expectString(row.base_url),
    api_key_configured: expectBoolean(row.api_key_configured), interval_seconds: expectNumber(row.interval_seconds),
    timeout_seconds: expectNumber(row.timeout_seconds), latency_threshold_ms: expectNumber(row.latency_threshold_ms),
    failure_threshold: expectNumber(row.failure_threshold), recovery_threshold: expectNumber(row.recovery_threshold),
    cooldown_seconds: expectNumber(row.cooldown_seconds), notification_enabled: optionalBoolean(row.notification_enabled, true),
    recovery_notification_enabled: optionalBoolean(row.recovery_notification_enabled, true), enabled: expectBoolean(row.enabled),
    checks: expectArray(row.checks).map(parseOpenAICheck),
  };
}

function parseOpenAIResult(value: unknown): OpenAIResult {
  const row = expectRecord(value);
  return {
    checked_at: expectString(row.checked_at), status: parseOpenAIStatus(row.status), success: expectBoolean(row.success),
    latency_ms: expectNumber(row.latency_ms), http_status: optionalNumber(row.http_status),
  };
}

function parseOpenAIModelStatusView(value: unknown): OpenAIModelStatusView {
  const row = expectRecord(value);
  return {
    ...parseOpenAICheck(row), availability_24h: nullableNumber(row.availability_24h),
    availability_7d: nullableNumber(row.availability_7d), p95_latency_24h: nullableNumber(row.p95_latency_24h),
    samples_24h: expectNumber(row.samples_24h), samples_7d: expectNumber(row.samples_7d),
    recent_results: expectArray(row.recent_results).map(parseOpenAIResult),
  };
}

function parseOpenAIStatusResponse(value: unknown): OpenAIStatusResponse {
  const row = expectRecord(value);
  return {
    generated_at: expectString(row.generated_at),
    relays: expectArray(row.relays).map((relayValue) => {
      const relay = expectRecord(relayValue);
      return {
        id: expectNumber(relay.id), name: expectString(relay.name), enabled: expectBoolean(relay.enabled),
        models: expectArray(relay.models).map(parseOpenAIModelStatusView),
      };
    }),
  };
}

export async function fetchChecks() {
  const response = await requestEnvelope("/api/admin/monitoring/checks", {}, (value) => expectArray(value).map(parseCheck));
  return response.data;
}

export async function createCheck(input: SyntheticCheckInput) {
  await requestEnvelope("/api/admin/monitoring/checks", asJsonRequest(input, { method: "POST" }), parseCheck);
}

export async function updateCheck(id: number, input: SyntheticCheckInput) {
  await requestEnvelope("/api/admin/monitoring/checks/" + id, asJsonRequest(input, { method: "POST" }), acceptResponse);
}

export async function deleteCheck(id: number) {
  await requestEnvelope("/api/admin/monitoring/checks/" + id + "/delete", asJsonRequest({}, { method: "POST" }), acceptResponse);
}

export async function runCheck(id: number) {
  await requestEnvelope("/api/admin/monitoring/checks/" + id + "/run", asJsonRequest({}, { method: "POST" }), acceptResponse);
}

export async function fetchCheckResults(id: number, limit: number, signal?: AbortSignal) {
  const response = await requestEnvelope(
    `/api/admin/monitoring/checks/${id}/results?limit=${limit}`,
    { signal },
    (value) => expectArray(value).map(parseSyntheticResult),
  );
  return response.data;
}

export async function fetchIncidents(status: IncidentStatus | "all", signal?: AbortSignal) {
  const response = await requestEnvelope("/api/admin/monitoring/incidents?status=" + status, { signal }, (value) => expectArray(value).map(parseIncident));
  return response.data;
}

export async function fetchIncident(id: number, signal?: AbortSignal) {
  const response = await requestEnvelope(`/api/admin/monitoring/incidents/${id}`, { signal }, parseIncidentDetail);
  return response.data;
}

export async function fetchIncidentSummary(signal?: AbortSignal) {
  const response = await requestEnvelope("/api/admin/monitoring/incidents/summary", { signal }, parseIncidentSummary);
  return response.data;
}

export async function updateIncidentStatus(id: number, action: "acknowledge" | "mute" | "unmute", until?: string) {
  const body = action === "mute" ? { mode: until ? "until_time" : "until_recovery", ...(until ? { until } : {}) } : {};
  await requestEnvelope(`/api/admin/monitoring/incidents/${id}/${action}`, asJsonRequest(body, { method: "POST" }), acceptResponse);
}

export async function fetchMaintenanceWindows() {
  const response = await requestEnvelope("/api/admin/monitoring/maintenance", {}, (value) => expectArray(value).map(parseWindow));
  return response.data;
}

export async function createMaintenanceWindow(input: MaintenanceWindowInput) {
  await requestEnvelope("/api/admin/monitoring/maintenance", asJsonRequest(input, { method: "POST" }), parseWindow);
}

export async function updateMaintenanceWindow(id: number, input: MaintenanceWindowInput) {
  await requestEnvelope("/api/admin/monitoring/maintenance/" + id, asJsonRequest(input, { method: "POST" }), acceptResponse);
}

export async function deleteMaintenanceWindow(id: number) {
  await requestEnvelope("/api/admin/monitoring/maintenance/" + id + "/delete", asJsonRequest({}, { method: "POST" }), acceptResponse);
}

export async function fetchOpenAIRelays() {
  const response = await requestEnvelope("/api/admin/monitoring/openai/relays", {}, (value) => expectArray(value).map(parseOpenAIRelay));
  return response.data;
}

export async function createOpenAIRelay(input: OpenAIRelayInput) {
  await requestEnvelope("/api/admin/monitoring/openai/relays", asJsonRequest(input, { method: "POST" }), acceptResponse);
}

export async function updateOpenAIRelay(id: number, input: OpenAIRelayInput) {
  await requestEnvelope(`/api/admin/monitoring/openai/relays/${id}`, asJsonRequest(input, { method: "POST" }), acceptResponse);
}

export async function deleteOpenAIRelay(id: number) {
  await requestEnvelope(`/api/admin/monitoring/openai/relays/${id}/delete`, asJsonRequest({}, { method: "POST" }), acceptResponse);
}

export async function fetchOpenAIStatus(signal?: AbortSignal) {
  const response = await requestEnvelope("/api/admin/monitoring/openai/status", { signal }, parseOpenAIStatusResponse);
  return response.data;
}
