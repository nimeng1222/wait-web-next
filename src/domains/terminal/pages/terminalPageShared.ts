import type { AuditLog } from "@/domains/logs/types";

export type ClientBrief = {
  uuid: string;
  name: string;
};

export type ConnectionStatus = "idle" | "connecting" | "connected" | "closed" | "error";

export const terminalReconnectStabilityMs = 15_000;

export class TerminalReconnectBudget {
  private attempts = 0;

  constructor(private readonly maximumAttempts = 3) {}

  reset() {
    this.attempts = 0;
  }

  takeNext(): number | null {
    if (this.attempts >= this.maximumAttempts) {
      return null;
    }
    this.attempts += 1;
    return this.attempts;
  }
}

export function statusLabel(status: ConnectionStatus, langOrT: "zh" | "en" | ((key: string) => string)) {
  const copy: Record<ConnectionStatus, string> = {
    connecting: typeof langOrT === "function" ? langOrT("terminal.status.connecting") : langOrT === "zh" ? "\xe8\xbf\x9e\xe6\x8e\xa5\xe4\xb8\xad" : "Connecting",
    connected: typeof langOrT === "function" ? langOrT("terminal.status.connected") : langOrT === "zh" ? "\xe5\xb7\xb2\xe8\xbf\x9e\xe6\x8e\xa5" : "Connected",
    closed: typeof langOrT === "function" ? langOrT("terminal.status.closed") : langOrT === "zh" ? "\xe5\xb7\xb2\xe6\x96\xad\xe5\xbc\x80" : "Disconnected",
    error: typeof langOrT === "function" ? langOrT("terminal.status.error") : langOrT === "zh" ? "\xe8\xbf\x9e\xe6\x8e\xa5\xe9\x94\x99\xe8\xaf\xaf" : "Connection Error",
    idle: typeof langOrT === "function" ? langOrT("terminal.status.idle") : langOrT === "zh" ? "\xe6\x9c\xaa\xe8\xbf\x9e\xe6\x8e\xa5" : "Not Connected",
  };
  return copy[status];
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

export function describeTerminalCloseCode(code: number, langOrT: "zh" | "en" | ((key: string) => string)) {
  const isZh = typeof langOrT === "function" ? langOrT("common.locale") === "zh" : langOrT === "zh";
  const messages: Record<number, string> = {
    4000: isZh ? "\xe8\xa2\xab\xe6\x8e\xa7\xe7\xab\xaf\xe8\xbf\x9e\xe6\x8e\xa5\xe8\xb6\x85\xe6\x97\xb6\xef\xbc\x8c\xe6\x9c\x8d\xe5\x8a\xa1\xe7\xab\xaf\xe5\xb7\xb2\xe5\x85\xb3\xe9\x97\xa8\xe6\x9c\xac\xe6\xac\xa1\xe7\xbb\x88\xe7\xab\xaf\xe4\xbc\x9a\xe8\xaf\x9d" : "Agent connection timed out, and the server closed this terminal session",
    4008: isZh ? "\xe7\xbb\x88\xe7\xab\xaf\xe7\xa9\xba\xe9\x97\xb2\xe8\xb6\x85\xe6\x97\xb6\xef\xbc\x8c\xe6\x9c\x8d\xe5\x8a\xa1\xe7\xab\xaf\xe5\xb7\xb2\xe5\x85\xb3\xe9\x97\xa8\xe6\x9c\xac\xe6\xac\xa1\xe4\xbc\x9a\xe8\xaf\x9d" : "Terminal idle timeout reached, and the server closed this session",
    4009: isZh ? "\xe7\xbb\x88\xe7\xab\xaf\xe4\xbc\x9a\xe8\xaf\x9d\xe8\xb6\x85\xe8\xbf\x87\xe6\x9c\x80\xe5\xa4\xa7\xe6\x97\xb6\xe9\x95\xbf\xef\xbc\x8c\xe6\x9c\x8d\xe5\x8a\xa1\xe7\xab\xaf\xe5\xb7\xb2\xe5\x85\xb3\xe9\x97\xa8\xe6\x9c\xac\xe6\xac\xa1\xe4\xbc\x9a\xe8\xaf\x9d" : "Terminal session exceeded the maximum duration, and the server closed this session",
    4010: isZh ? "\xe7\xbb\x88\xe7\xab\xaf\xe4\xbc\x9a\xe8\xaf\x9d\xe8\xa7\xa6\xe5\x8f\x91\xe5\xb9\xb6\xe5\x8f\x91\xe9\x99\x90\xe5\x88\xb6\xef\xbc\x8c\xe6\x9c\x8d\xe5\x8a\xa1\xe7\xab\xaf\xe5\xb7\xb2\xe6\x8b\x92\xe7\xbb\x9d\xe6\x9c\xac\xe6\xac\xa1\xe8\xbf\x9e\xe6\x8e\xa5" : "Terminal session limit reached, and the server rejected this connection",
  };
  return messages[code] ?? null;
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
