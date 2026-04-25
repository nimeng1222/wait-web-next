export type PingTask = {
  id: number;
  name: string;
  type: "icmp" | "tcp" | "http" | string;
  target: string;
  clients: string[];
  interval: number;
  weight?: number;
};

export type PingTaskForm = {
  name: string;
  type: "icmp" | "tcp" | "http";
  target: string;
  clients: string[];
  interval: number;
};
