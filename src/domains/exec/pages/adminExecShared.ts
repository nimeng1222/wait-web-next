import {
  expectArray,
  expectNumber,
  expectRecord,
  expectString,
  requestEnvelope,
} from "@/shared/utils/http";

export type ExecTaskCopy = {
  historyFailed: string;
  errTimeout: string;
  errExecFailed: string;
  errTaskFailed: string;
  execDisabled: string;
  errNoCommand: string;
  errNoNodes: string;
};

export type ExecNode = {
  uuid: string;
  name: string;
};

export type TaskResult = {
  task_id: string;
  client: string;
  client_info?: {
    uuid: string;
    name: string;
  };
  result: string;
  exit_code: number | null;
  finished_at: string | null;
  created_at: string;
};

export type ExecTaskResponse = {
  task_id: string;
  action?: string;
  clients: string[];
};

export type ExecHistoryTask = {
  task_id: string;
  clients: string[];
  command: string;
  reason: string;
  risk_level: string;
  requested_by: string;
  request_ip: string;
  created_at: string;
  status: string;
  requested_count: number;
  finished_count: number;
  success_count: number;
  failed_count: number;
  pending_count: number;
  results: TaskResult[];
};

function nullableString(value: unknown, message: string) {
  return value === null || value === undefined ? null : expectString(value, message);
}

function nullableNumber(value: unknown, message: string) {
  return value === null || value === undefined ? null : expectNumber(value, message);
}

// Polling and history are high-frequency paths; validate before state updates.
// review-2026-08-16 P3-13
export function parseTaskResult(value: unknown, fallbackTaskID?: string): TaskResult {
  const record = expectRecord(value, "Expected exec task result");
  const taskID = record.task_id === null || record.task_id === undefined
    ? fallbackTaskID
    : expectString(record.task_id, "Expected result task_id");
  if (!taskID) {
    throw new Error("Expected result task_id");
  }

  let clientInfo: TaskResult["client_info"];
  if (record.client_info !== null && record.client_info !== undefined) {
    const info = expectRecord(record.client_info, "Expected result client_info");
    clientInfo = {
      uuid: expectString(info.uuid, "Expected result client_info uuid"),
      name: expectString(info.name, "Expected result client_info name"),
    };
  }

  return {
    task_id: taskID,
    client: expectString(record.client, "Expected result client"),
    ...(clientInfo ? { client_info: clientInfo } : {}),
    result: expectString(record.result, "Expected task result output"),
    exit_code: nullableNumber(record.exit_code, "Expected task result exit_code"),
    finished_at: nullableString(record.finished_at, "Expected task result finished_at"),
    created_at: expectString(record.created_at, "Expected task result created_at"),
  };
}

export function parseTaskResults(value: unknown): TaskResult[] {
  return expectArray(value, "Expected exec task result list").map((item) => parseTaskResult(item));
}

export function parseExecTaskResponse(value: unknown): ExecTaskResponse {
  const record = expectRecord(value, "Expected exec task response");
  return {
    task_id: expectString(record.task_id, "Expected exec task_id"),
    action: record.action === null || record.action === undefined
      ? undefined
      : expectString(record.action, "Expected exec action"),
    clients: expectArray(record.clients, "Expected exec clients").map((client) => expectString(client, "Expected exec client uuid")),
  };
}

function parseExecHistoryTask(value: unknown): ExecHistoryTask {
  const record = expectRecord(value, "Expected exec history task");
  const taskID = expectString(record.task_id, "Expected history task_id");
  const resultRows = record.results === null || record.results === undefined
    ? []
    : expectArray(record.results, "Expected history task results");
  return {
    task_id: taskID,
    clients: expectArray(record.clients, "Expected history task clients").map((client) => expectString(client, "Expected history client uuid")),
    command: expectString(record.command, "Expected history command"),
    reason: expectString(record.reason, "Expected history reason"),
    risk_level: expectString(record.risk_level, "Expected history risk_level"),
    requested_by: expectString(record.requested_by, "Expected history requested_by"),
    request_ip: expectString(record.request_ip, "Expected history request_ip"),
    created_at: expectString(record.created_at, "Expected history created_at"),
    status: expectString(record.status, "Expected history status"),
    requested_count: expectNumber(record.requested_count, "Expected history requested_count"),
    finished_count: expectNumber(record.finished_count, "Expected history finished_count"),
    success_count: expectNumber(record.success_count, "Expected history success_count"),
    failed_count: expectNumber(record.failed_count, "Expected history failed_count"),
    pending_count: expectNumber(record.pending_count, "Expected history pending_count"),
    results: resultRows.map((item) => parseTaskResult(item, taskID)),
  };
}

function parseExecHistory(value: unknown) {
  const rows = value === null ? [] : expectArray(value, "Expected exec history list");
  return rows.map(parseExecHistoryTask);
}

export function resolveNodeName(uuid: string, nodes: ExecNode[]) {
  return nodes.find((node) => node.uuid === uuid)?.name || uuid;
}

export async function fetchExecHistory(keyword: string, riskLevel: string) {
  const search = new URLSearchParams({
    limit: "12",
  });

  if (keyword.trim()) {
    search.set("keyword", keyword.trim());
  }
  if (riskLevel !== "all") {
    search.set("risk_level", riskLevel);
  }

  const response = await requestEnvelope<ExecHistoryTask[]>(`/api/admin/task/all?${search.toString()}`, {}, parseExecHistory);
  return response.data;
}

export function riskLevelClass(level: string) {
  return level.toLowerCase() === "high" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
}

export function taskStatusClass(status: string) {
  switch (status.toLowerCase()) {
    case "success":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
    case "failed":
      return "bg-red-500/10 text-red-600 dark:text-red-400";
    case "partial":
      return "bg-orange-500/10 text-orange-600 dark:text-orange-400";
    case "running":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
    default:
      return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
  }
}
