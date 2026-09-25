export type NodeBasicInfo = {
  uuid: string;
  name: string;
  cpu_name: string;
  virtualization: string;
  arch: string;
  cpu_cores: number;
  os: string;
  kernel_version: string;
  gpu_name: string;
  region: string;
  mem_total: number;
  swap_total: number;
  disk_total: number;
  version: string;
  weight: number;
  price: number;
  tags: string;
  billing_cycle: number;
  currency: string;
  group: string;
  public_remark: string;
  traffic_limit: number;
  traffic_limit_type?: "sum" | "max" | "min" | "up" | "down";
  traffic_reset_type?: "none" | "month_start" | "purchase_day";
  purchase_date?: string | null;
  expired_at: string;
  created_at: string;
  updated_at: string;
  ipv4?: string;
  ipv6?: string;
};

export type LiveDataRecord = {
  cpu: {
    usage: number;
  };
  ram: {
    used: number;
  };
  swap: {
    used: number;
  };
  load: {
    load1: number;
    load5: number;
    load15: number;
  };
  disk: {
    used: number;
  };
  network: {
    up: number;
    down: number;
    totalUp: number;
    totalDown: number;
    cycleUp?: number;
    cycleDown?: number;
  };
  connections: {
    tcp: number;
    udp: number;
  };
  gpu?: {
    count: number;
    average_usage: number;
    detailed_info: Array<{
      name: string;
      memory_total: number;
      memory_used: number;
      utilization: number;
      temperature: number;
    }>;
  };
  /** Host temperature in °C. Omitted when missing/unsupported so UI can show status. */
  temp?: number;
  /** ok | unsupported | unavailable | error | missing */
  temp_status?: "ok" | "unsupported" | "unavailable" | "error" | "missing" | string;
  uptime: number;
  process: number;
  message: string;
  updated_at: string | number;
};

export type LiveData = {
  online: string[];
  data: Record<string, LiveDataRecord>;
};

export type HostTempStatus = "ok" | "missing" | "unsupported" | "unavailable" | "error" | string;
