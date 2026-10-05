export type AuditLog = {
  id: number;
  ip: string;
  uuid: string;
  message: string;
  msg_type: string;
  time: string;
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
