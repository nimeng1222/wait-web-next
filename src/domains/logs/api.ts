import { expectArray, expectNumber, expectRecord, expectString, requestEnvelope } from "@/shared/utils/http";
import type { LogFilters, LogsPayload } from "./types";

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
