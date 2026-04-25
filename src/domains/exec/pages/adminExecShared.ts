import { requestEnvelope } from "@/shared/utils/http";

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

  const response = await requestEnvelope<ExecHistoryTask[]>(`/api/admin/task/all?${search.toString()}`);
  return Array.isArray(response.data) ? response.data : [];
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
