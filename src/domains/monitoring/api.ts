import {
  asJsonRequest,
  expectArray,
  expectBoolean,
  expectNumber,
  expectRecord,
  expectString,
  requestEnvelope,
} from "@/shared/utils/http";
import type { Incident, IncidentStatus, MaintenanceWindow, MaintenanceWindowInput, SyntheticCheck, SyntheticCheckInput } from "./types";

function nullableString(value: unknown) {
  return value === null || value === undefined ? null : expectString(value);
}

function stringArray(value: unknown) {
  if (value === null || value === undefined) return [];
  return expectArray(value).map((item) => expectString(item));
}

const acceptResponse = (value: unknown) => value;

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
    cooldown_seconds: expectNumber(row.cooldown_seconds), enabled: expectBoolean(row.enabled),
    consecutive_failures: expectNumber(row.consecutive_failures), consecutive_successes: expectNumber(row.consecutive_successes),
    last_success: expectBoolean(row.last_success), last_latency_ms: expectNumber(row.last_latency_ms),
    last_message: expectString(row.last_message), last_checked_at: nullableString(row.last_checked_at),
    last_notified_at: nullableString(row.last_notified_at),
  };
}

function parseIncident(value: unknown): Incident {
  const row = expectRecord(value);
  const status = expectString(row.status);
  if (!["open", "acknowledged", "resolved"].includes(status)) throw new Error("Invalid incident status");
  return {
    id: expectNumber(row.id), fingerprint: expectString(row.fingerprint), source_type: expectString(row.source_type),
    source_id: expectString(row.source_id), node_uuid: expectString(row.node_uuid), title: expectString(row.title),
    message: expectString(row.message), severity: expectString(row.severity), status: status as IncidentStatus,
    first_seen_at: expectString(row.first_seen_at), last_seen_at: expectString(row.last_seen_at),
    acknowledged_at: nullableString(row.acknowledged_at), resolved_at: nullableString(row.resolved_at),
    occurrence_count: expectNumber(row.occurrence_count),
  };
}

function parseWindow(value: unknown): MaintenanceWindow {
  const row = expectRecord(value);
  return {
    id: expectNumber(row.id), name: expectString(row.name), starts_at: expectString(row.starts_at),
    ends_at: expectString(row.ends_at), check_ids: stringArray(row.check_ids), node_uuids: stringArray(row.node_uuids),
    enabled: expectBoolean(row.enabled),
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

export async function fetchIncidents(status: IncidentStatus | "all") {
  const response = await requestEnvelope("/api/admin/monitoring/incidents?status=" + status, {}, (value) => expectArray(value).map(parseIncident));
  return response.data;
}

export async function updateIncidentStatus(id: number, action: "acknowledge" | "resolve") {
  await requestEnvelope(`/api/admin/monitoring/incidents/${id}/${action}`, asJsonRequest({}, { method: "POST" }), acceptResponse);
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
