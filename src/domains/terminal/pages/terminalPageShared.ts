import type { AuditLog } from "@/domains/logs/types";

export type ClientBrief = {
  uuid: string;
  name: string;
};

export type ConnectionStatus = "idle" | "connecting" | "connected" | "closed" | "error";

export function statusLabel(status: ConnectionStatus, lang: "zh" | "en") {
  const copy = lang === "zh"
    ? { connecting: "连接中", connected: "已连接", closed: "已断开", error: "连接错误", idle: "未连接" }
    : { connecting: "Connecting", connected: "Connected", closed: "Disconnected", error: "Connection Error", idle: "Not Connected" };
  switch (status) {
    case "connecting": return copy.connecting;
    case "connected": return copy.connected;
    case "closed": return copy.closed;
    case "error": return copy.error;
    default: return copy.idle;
  }
}

export function nowTime() {
  return new Date().toLocaleTimeString();
}

export function normalizeCommandInput(input: string) {
  return Array.from(input).filter((char) => {
    const code = char.charCodeAt(0);
    return code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20 && code !== 0x7f);
  }).join("");
}

export function shouldAutoReconnectByCloseCode(code: number) {
  if (code === 1000 || code === 1001 || code === 1008) {
    return false;
  }
  if (code >= 4001 && code <= 4999) {
    return false;
  }
  return true;
}

export function describeTerminalCloseCode(code: number, lang: "zh" | "en") {
  const messages = lang === "zh"
    ? {
      4000: "被控端连接超时，服务端已关闭本次终端会话",
      4008: "终端空闲超时，服务端已关闭本次会话",
      4009: "终端会话超过最大时长，服务端已关闭本次会话",
      4010: "终端会话触发并发限制，服务端已拒绝本次连接",
    }
    : {
      4000: "Agent connection timed out, and the server closed this terminal session",
      4008: "Terminal idle timeout reached, and the server closed this session",
      4009: "Terminal session exceeded the maximum duration, and the server closed this session",
      4010: "Terminal session limit reached, and the server rejected this connection",
    };

  return messages[code as keyof typeof messages] ?? null;
}

export function statusBadgeClass(status: ConnectionStatus) {
  if (status === "connected") return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
  if (status === "connecting") return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return "bg-red-500/10 text-red-600 dark:text-red-400";
}

export function summarizeAuditMessage(message: string) {
  const normalized = message.trim().replace(/\s+/g, " ");
  if (normalized.length <= 120) {
    return normalized;
  }
  return `${normalized.slice(0, 117)}...`;
}

export function extractAuditLogKeyword(message: string) {
  const clientMatch = message.match(/client=([^,\s]+)/i);
  if (clientMatch?.[1]) {
    return clientMatch[1];
  }

  const terminalMatch = message.match(/terminal id:([^,\s]+)/i) || message.match(/id=([^,\s]+)/i);
  if (terminalMatch?.[1]) {
    return terminalMatch[1];
  }

  return "terminal";
}

export function resolveSelectedAuditLog(auditLogs: AuditLog[], selectedAuditId: number | null) {
  if (selectedAuditId !== null) {
    return auditLogs.find((item) => item.id === selectedAuditId) ?? auditLogs[0] ?? null;
  }
  return auditLogs[0] ?? null;
}
