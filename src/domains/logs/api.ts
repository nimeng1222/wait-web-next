import { expectArray, expectNumber, expectRecord, expectString, requestEnvelope } from "@/shared/utils/http";
import type { AuditExecTask, LogFilters, LogsPayload, SensitiveAuditSummary } from "./types";

function parseAuditLog(value: unknown) {
  const record = expectRecord(value, "Expected audit log object");
  return {
    id: expectNumber(record.id, "Expected audit log id"),
    ip: expectString(record.ip, "Expected audit log ip"),
    uuid: expectString(record.uuid, "Expected audit log uuid"),
    message: expectString(record.message, "Expected audit log message"),
    msg_type: expectString(record.msg_type, "Expected audit log msg_type"),
    time: expectString(record.time, "Expected audit log time"),
  };
}

function parseLogsPayload(value: unknown): LogsPayload {
  const record = expectRecord(value, "Expected logs payload object");
  return {
    logs: (record.logs === null ? [] : expectArray(record.logs, "Expected logs array")).map(parseAuditLog),
    total: expectNumber(record.total, "Expected logs total"),
  };
}

function parseAuditExecTask(value: unknown): AuditExecTask {
  const record = expectRecord(value, "Expected audit task object");
  return {
    task_id: expectString(record.task_id, "Expected task_id"),
    clients: (record.clients === null ? [] : expectArray(record.clients, "Expected task clients")).map((item) => expectString(item, "Expected task client uuid")),
    command: expectString(record.command, "Expected task command"),
    reason: expectString(record.reason, "Expected task reason"),
    risk_level: expectString(record.risk_level, "Expected task risk level"),
    requested_by: expectString(record.requested_by, "Expected task requester"),
    request_ip: expectString(record.request_ip, "Expected task request ip"),
    created_at: expectString(record.created_at, "Expected task created_at"),
    status: expectString(record.status, "Expected task status"),
    requested_count: expectNumber(record.requested_count, "Expected task requested_count"),
    finished_count: expectNumber(record.finished_count, "Expected task finished_count"),
    success_count: expectNumber(record.success_count, "Expected task success_count"),
    failed_count: expectNumber(record.failed_count, "Expected task failed_count"),
    pending_count: expectNumber(record.pending_count, "Expected task pending_count"),
  };
}

export async function fetchLogs(page: number, limit: number, filters: LogFilters, signal?: AbortSignal) {
  const search = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (filters.msg_type.trim()) {
    search.set("msg_type", filters.msg_type.trim());
  }
  if (filters.uuid.trim()) {
    search.set("uuid", filters.uuid.trim());
  }
  if (filters.keyword.trim()) {
    search.set("keyword", filters.keyword.trim());
  }

  const response = await requestEnvelope<LogsPayload>(`/api/admin/logs?${search.toString()}`, { signal }, parseLogsPayload);
  return response.data;
}

export async function fetchSensitiveAuditSummary(signal?: AbortSignal): Promise<SensitiveAuditSummary> {
  const [highRiskResponse, recentTasksResponse, terminalPayload] = await Promise.all([
    requestEnvelope<AuditExecTask[]>("/api/admin/task/all?limit=8&risk_level=high", { signal }, (value) => (value === null ? [] : expectArray(value, "Expected high risk task list")).map(parseAuditExecTask)),
    requestEnvelope<AuditExecTask[]>("/api/admin/task/all?limit=12", { signal }, (value) => (value === null ? [] : expectArray(value, "Expected recent task list")).map(parseAuditExecTask)),
    fetchLogs(1, 12, { msg_type: "terminal", uuid: "", keyword: "" }, signal),
  ]);

  return {
    highRiskTasks: Array.isArray(highRiskResponse.data) ? highRiskResponse.data : [],
    recentTasks: Array.isArray(recentTasksResponse.data) ? recentTasksResponse.data : [],
    terminalLogs: Array.isArray(terminalPayload.logs) ? terminalPayload.logs : [],
  };
}
