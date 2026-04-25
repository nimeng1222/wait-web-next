export type AuditLog = {
  id: number;
  ip: string;
  uuid: string;
  message: string;
  msg_type: string;
  time: string;
};

export type AuditExecTask = {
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
};

export type LogFilters = {
  msg_type: string;
  uuid: string;
  keyword: string;
};

export type LogsPayload = {
  logs: AuditLog[];
  total: number;
};

export type SensitiveAuditSummary = {
  highRiskTasks: AuditExecTask[];
  recentTasks: AuditExecTask[];
  terminalLogs: AuditLog[];
};
