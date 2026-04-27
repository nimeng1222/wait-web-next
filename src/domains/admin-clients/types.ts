export type AdminClient = {
  uuid: string;
  name: string;
  cpu_name: string;
  virtualization: string;
  arch: string;
  cpu_cores: number;
  os: string;
  gpu_name: string;
  ipv4: string;
  ipv6: string;
  region: string;
  mem_total: number;
  swap_total: number;
  disk_total: number;
  version: string;
  weight: number;
  price: number;
  remark?: string;
  public_remark: string;
  group?: string;
  billing_cycle: number;
  currency: string;
  purchase_date?: string | null;
  expired_at: string | null;
  created_at: string;
  updated_at: string;
  tags?: string;
  traffic_limit: number;
  traffic_limit_type: "sum" | "max" | "min" | "up" | "down";
  traffic_reset_type: "none" | "month_start" | "purchase_day";
};

export type NewClientResponse = {
  status: string;
  uuid: string;
  token: string;
  message?: string;
};

export type AdminClientListPage = {
  items: AdminClient[];
  filteredTotal: number;
  total: number;
  page: number;
  limit: number;
};
