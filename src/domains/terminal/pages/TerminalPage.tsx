import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, PlugZap, RefreshCw, TerminalSquare, Trash2 } from "lucide-react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

import { requestJsonWithHeaders } from "@/shared/utils/http";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";
import { fetchLogs } from "@/domains/logs/api";
import type { AuditLog } from "@/domains/logs/types";
import { useSiteSettings } from "@/domains/settings/hooks/useSiteSettings";
import { buildTerminalWebSocketUrl } from "@/domains/terminal/ws";
import { TerminalAuditSection } from "./TerminalAuditSection";
import {
  describeTerminalCloseCode,
  normalizeCommandInput,
  nowTime,
  resolveSelectedAuditLog,
  shouldAutoReconnectByCloseCode,
  statusBadgeClass,
  statusLabel,
  type ClientBrief,
  type ConnectionStatus,
} from "./terminalPageShared";

async function fetchAllClientBriefs() {
  const pageSize = 200;
  let currentPage = 1;
  let totalPages = 1;
  const clients: ClientBrief[] = [];

  while (currentPage <= totalPages) {
    // review M3：原实现用裸 fetch 绕过统一 401 兜底。需要读 X-Total-Count
    // 做分页 totalPages 计算，改用 requestJsonWithHeaders。
    const { data, headers } = await requestJsonWithHeaders(
      `/api/admin/client/list?page=${currentPage}&limit=${pageSize}`,
      {},
      (body) => (Array.isArray(body) ? body : []),
    );

    const pageClients = data.map((item) => ({ uuid: String(item.uuid ?? ""), name: String(item.name ?? item.uuid ?? "") }));
    clients.push(...pageClients);

    const filteredTotalHeader = headers.get("X-Total-Count");
    const filteredTotal = Number.parseInt(filteredTotalHeader ?? "", 10);
    if (Number.isFinite(filteredTotal) && filteredTotal > 0) {
      totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
    } else {
      totalPages = currentPage;
    }
    currentPage += 1;
  }

  return clients;
}

export function TerminalPage() {
  const { t } = useLang();
  const copy = useMemo(() => ({
    statusIdle: t("terminalPage.statusIdle"),
    statusConnecting: t("terminalPage.statusConnecting"),
    statusConnected: t("terminalPage.statusConnected"),
    statusClosed: t("terminalPage.statusClosed"),
    statusError: t("terminalPage.statusError"),
    noSelection: t("terminalPage.noSelection"),
    noAvailableNodes: t("terminalPage.noAvailableNodes"),
    terminalNotConnected: t("terminalPage.terminalNotConnected"),
    pleaseSelectNode: t("terminalPage.pleaseSelectNode"),
    connectingLog: t("terminalPage.connectingLog"),
    reconnectingLog: t("terminalPage.reconnectingLog"),
    connectionEstablished: t("terminalPage.connectionEstablished"),
    connectionTimeout: t("terminalPage.connectionTimeout"),
    connectionClosed: t("terminalPage.connectionClosed"),
    connectionClosedNoReconnect: t("terminalPage.connectionClosedNoReconnect"),
    policyCloseNoReconnect: t("terminalPage.policyCloseNoReconnect"),
    reconnectExceeded: t("terminalPage.reconnectExceeded"),
    autoReconnecting: t("terminalPage.autoReconnecting"),
    connectionFailed: t("terminalPage.connectionFailed"),
    connectionErrorLog: t("terminalPage.connectionErrorLog"),
    noNodesAvailable: t("terminalPage.noNodesAvailable"),
    loadClientsFailed: t("terminalPage.loadClientsFailed"),
    terminalDisabled: t("terminalPage.terminalDisabled"),
    terminalClearSuccess: t("terminalPage.terminalClearSuccess"),
    ctrlCSent: t("terminalPage.ctrlCSent"),
    terminalNotInitialized: t("terminalPage.terminalNotInitialized"),
    copySuccess: t("terminalPage.copySuccess"),
    copyFailed: t("terminalPage.copyFailed"),
    clipboardEmpty: t("terminalPage.clipboardEmpty"),
    pasteSuccess: t("terminalPage.pasteSuccess"),
    pasteFailed: t("terminalPage.pasteFailed"),
    terminalTitle: t("terminalPage.terminalTitle"),
    terminalSubtitle: t("terminalPage.terminalSubtitle"),
    terminalHeader: t("terminalPage.terminalHeader"),
    targetNode: t("terminalPage.targetNode"),
    currentNode: t("terminalPage.currentNode"),
    connectTime: t("terminalPage.connectTime"),
    connect: t("terminalPage.connect"),
    reconnect: t("terminalPage.reconnect"),
    disconnect: t("terminalPage.disconnect"),
    refreshNodes: t("terminalPage.refreshNodes"),
    clearOutput: t("terminalPage.clearOutput"),
    sendCtrlC: t("terminalPage.sendCtrlC"),
    shortcuts: t("terminalPage.shortcuts"),
    consoleHeader: t("terminalPage.consoleHeader"),
    consoleTitle: t("terminalPage.consoleTitle"),
    consoleDescription: t("terminalPage.consoleDescription"),
    auditTitle: t("terminalPage.auditTitle"),
    auditDescription: t("terminalPage.auditDescription"),
    auditKeyword: t("terminalPage.auditKeyword"),
    auditKeywordPlaceholder: t("terminalPage.auditKeywordPlaceholder"),
    auditScope: t("terminalPage.auditScope"),
    auditRefresh: t("terminalPage.auditRefresh"),
    auditOpenLogs: t("terminalPage.auditOpenLogs"),
    auditOpenSelectedLog: t("terminalPage.auditOpenSelectedLog"),
    auditLoading: t("terminalPage.auditLoading"),
    auditEmpty: t("terminalPage.auditEmpty"),
    auditLoadFailed: t("terminalPage.auditLoadFailed"),
    auditDetailTitle: t("terminalPage.auditDetailTitle"),
    auditDetailDescription: t("terminalPage.auditDetailDescription"),
    auditNoSelection: t("terminalPage.auditNoSelection"),
    auditTime: t("terminalPage.auditTime"),
    auditRequester: t("terminalPage.auditRequester"),
    auditIp: t("terminalPage.auditIp"),
    auditMessage: t("terminalPage.auditMessage"),
    copyOutput: t("terminalPage.copyOutput"),
    pasteAndSend: t("terminalPage.pasteAndSend"),
    send: t("terminalPage.send"),
    placeholder: t("terminalPage.placeholder"),
  }), [t]);
  const { settings, loading: settingsLoading } = useSiteSettings();
  const [clients, setClients] = useState<ClientBrief[]>([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [selectedUuid, setSelectedUuid] = useState("");
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [command, setCommand] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [connectedAt, setConnectedAt] = useState<string | null>(null);
  const [auditKeyword, setAuditKeyword] = useState("");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [selectedAuditId, setSelectedAuditId] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const selectedUuidRef = useRef("");
  const statusRef = useRef<ConnectionStatus>("idle");
  const heartbeatRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const resizeDebounceRef = useRef<number | null>(null);
  const terminalHostRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const connectAttemptRef = useRef(0);
  const connectRef = useRef<(uuid: string) => void>(() => {});
  const refreshClientsRef = useRef<() => Promise<void>>(async () => {});
  const manualCloseAttemptRef = useRef<number | null>(null);
  const autoReconnectCountRef = useRef(0);
  const allowAutoReconnectRef = useRef(true);
  const lastResizeRef = useRef<{ cols: number; rows: number } | null>(null);

  const writeTerminal = useCallback((text: string) => {
    terminalRef.current?.write(text);
  }, []);

  const writeTerminalLine = useCallback((line: string) => {
    terminalRef.current?.writeln(line);
  }, []);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    selectedUuidRef.current = selectedUuid;

    if (!selectedUuid) {
      return;
    }

    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("uuid", selectedUuid);
    window.history.replaceState({}, "", `${nextUrl.pathname}${nextUrl.search}`);
  }, [selectedUuid]);

  const selectedClientName = useMemo(() => {
    return clients.find((item) => item.uuid === selectedUuid)?.name || selectedUuid || copy.noSelection;
  }, [clients, selectedUuid, copy.noSelection]);
  const auditQueryKeyword = useMemo(() => [selectedUuid, auditKeyword.trim()].filter(Boolean).join(" "), [auditKeyword, selectedUuid]);
  const selectedAuditLog = useMemo(() => resolveSelectedAuditLog(auditLogs, selectedAuditId), [auditLogs, selectedAuditId]);

  const loadAuditLogs = useCallback(async (preferredAuditId?: number) => {
    if (!selectedUuid) {
      setAuditLogs([]);
      setSelectedAuditId(null);
      setAuditError(null);
      return;
    }

    setAuditLoading(true);
    setAuditError(null);

    try {
      const payload = await fetchLogs(1, 12, {
        msg_type: "terminal",
        uuid: "",
        keyword: auditQueryKeyword,
      });
      const nextLogs = Array.isArray(payload.logs) ? payload.logs : [];
      setAuditLogs(nextLogs);
      setSelectedAuditId((current) => {
        if (preferredAuditId && nextLogs.some((item) => item.id === preferredAuditId)) {
          return preferredAuditId;
        }
        if (current !== null && nextLogs.some((item) => item.id === current)) {
          return current;
        }
        return nextLogs[0]?.id ?? null;
      });
    } catch (cause) {
      setAuditError(cause instanceof Error ? cause.message : copy.auditLoadFailed);
    } finally {
      setAuditLoading(false);
    }
  }, [auditQueryKeyword, copy.auditLoadFailed, selectedUuid]);

  const clearHeartbeat = useCallback(() => {
    if (heartbeatRef.current !== null) {
      window.clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const clearConnectTimeout = useCallback(() => {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const clearResizeDebounce = useCallback(() => {
    if (resizeDebounceRef.current !== null) {
      window.clearTimeout(resizeDebounceRef.current);
      resizeDebounceRef.current = null;
    }
  }, []);

  const sendBinary = useCallback(
    (text: string) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        setError(copy.terminalNotConnected);
        return false;
      }

      ws.send(new TextEncoder().encode(text));
      return true;
    },
    [copy.terminalNotConnected],
  );

  // sendBinary 依赖 copy（随语言变化）；XTerm 初始化 effect 若直接依赖它，切语言会重建终端、
  // 丢失滚动缓冲（review-fix Q-L5）。改为走 ref：onData 始终调用最新实现，effect 不因语言重建。
  const sendBinaryRef = useRef(sendBinary);
  useEffect(() => {
    sendBinaryRef.current = sendBinary;
  }, [sendBinary]);

  const sendResizeFrame = useCallback(
    (ws: WebSocket | null = wsRef.current) => {
      const term = terminalRef.current;
      const fitAddon = fitAddonRef.current;
      if (!term || !fitAddon) {
        return;
      }

      fitAddon.fit();

      if (!ws || ws.readyState !== WebSocket.OPEN) {
        return;
      }

      const cols = Math.max(20, term.cols);
      const rows = Math.max(8, term.rows);
      const previous = lastResizeRef.current;
      if (previous && previous.cols === cols && previous.rows === rows) {
        return;
      }

      lastResizeRef.current = { cols, rows };
      ws.send(JSON.stringify({ type: "resize", cols, rows }));
    },
    [],
  );

  const disconnect = useCallback(
    (nextStatus: ConnectionStatus = "closed", options?: { preserveSelection?: boolean }) => {
      allowAutoReconnectRef.current = false;
      autoReconnectCountRef.current = 0;
      clearReconnectTimer();
      clearConnectTimeout();
      clearResizeDebounce();
      clearHeartbeat();
      manualCloseAttemptRef.current = connectAttemptRef.current;

      const ws = wsRef.current;
      wsRef.current = null;

      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }

      if (!options?.preserveSelection) {
        setConnectedAt(null);
      }
      setStatus(nextStatus);
    },
    [clearConnectTimeout, clearHeartbeat, clearReconnectTimer, clearResizeDebounce],
  );

  const connect = useCallback(
    (uuid: string) => {
      if (!settings.allow_terminal_access) {
        setError(copy.terminalDisabled);
        return;
      }

      if (!uuid) {
        setError(copy.pleaseSelectNode);
        return;
      }

      const attempt = connectAttemptRef.current + 1;
      connectAttemptRef.current = attempt;

      allowAutoReconnectRef.current = true;
      clearReconnectTimer();
      clearConnectTimeout();
      setError(null);
      setInfo(null);
      setStatus("connecting");

      clearHeartbeat();
      clearResizeDebounce();
      lastResizeRef.current = null;
      const previous = wsRef.current;
      wsRef.current = null;
      if (previous && (previous.readyState === WebSocket.OPEN || previous.readyState === WebSocket.CONNECTING)) {
        manualCloseAttemptRef.current = attempt - 1;
        previous.close();
      }

      if (selectedUuidRef.current !== uuid) {
        setConnectedAt(null);
      }
      selectedUuidRef.current = uuid;

      const connectLogLabel = statusRef.current === "closed" || statusRef.current === "error" ? copy.reconnectingLog : copy.connectingLog;
      writeTerminalLine(`[${nowTime()}] ${connectLogLabel} ${uuid} ...`);

      const ws = new WebSocket(buildTerminalWebSocketUrl(uuid));
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        if (attempt !== connectAttemptRef.current) {
          ws.close();
          return;
        }

        clearConnectTimeout();
        autoReconnectCountRef.current = 0;
        manualCloseAttemptRef.current = null;
        setStatus("connected");
        const connectedNow = new Date().toLocaleString();
        setConnectedAt(connectedNow);
        writeTerminalLine(`[${nowTime()}] ${copy.connectionEstablished}`);
        void loadAuditLogs();

        sendResizeFrame(ws);
        terminalRef.current?.focus();
        heartbeatRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "heartbeat", timestamp: new Date().toISOString() }));
          }
        }, 10_000);
      };

      connectTimeoutRef.current = window.setTimeout(() => {
        connectTimeoutRef.current = null;
        if (attempt !== connectAttemptRef.current) {
          return;
        }
        if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) {
          writeTerminalLine(`[${nowTime()}] ${copy.connectionTimeout}`);
          ws.close(4000, "connect timeout");
        }
      }, 12_000);

      ws.onmessage = (event) => {
        if (attempt !== connectAttemptRef.current) {
          return;
        }

        if (typeof event.data === "string") {
          const text = event.data;
          const trimmed = text.trim();

          if (trimmed.startsWith("{")) {
            try {
              const payload = JSON.parse(trimmed) as Record<string, unknown>;
              if (payload.type === "heartbeat") {
                return;
              }

              // 纵深防御：虽然入口已校验 attempt，但未来若在此分支引入 await，
              // 没有二次校验可能让旧会话输出写入新会话（review-P1 #34）。
              if (attempt !== connectAttemptRef.current) return;
              writeTerminalLine(`[${nowTime()}] [system] ${JSON.stringify(payload)}`);
              return;
            } catch {
              // fallback to raw text
            }
          }

          if (attempt !== connectAttemptRef.current) return;
          writeTerminal(text);
          return;
        }

        if (event.data instanceof ArrayBuffer) {
          if (attempt !== connectAttemptRef.current) return;
          const text = new TextDecoder().decode(new Uint8Array(event.data));
          writeTerminal(text);
          return;
        }

        if (event.data instanceof Blob) {
          void event.data.arrayBuffer().then((buffer) => {
            if (attempt !== connectAttemptRef.current) {
              return;
            }
            const text = new TextDecoder().decode(new Uint8Array(buffer));
            writeTerminal(text);
          });
          return;
        }

        if (attempt !== connectAttemptRef.current) return;
        writeTerminal(String(event.data));
      };

      ws.onclose = (event) => {
        if (attempt !== connectAttemptRef.current) {
          return;
        }

        clearConnectTimeout();
        clearHeartbeat();
        void loadAuditLogs();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }

        const wasManual = manualCloseAttemptRef.current === attempt;
        if (wasManual) {
          manualCloseAttemptRef.current = null;
          return;
        }

        if (selectedUuidRef.current !== uuid) {
          return;
        }

        if (!allowAutoReconnectRef.current) {
          return;
        }

        const nextConnection = wsRef.current;
        if (nextConnection && (nextConnection.readyState === WebSocket.OPEN || nextConnection.readyState === WebSocket.CONNECTING)) {
          return;
        }

        setStatus("closed");
        writeTerminalLine(`[${nowTime()}] ${copy.connectionClosed} (code=${event.code})`);

        const closeReason = describeTerminalCloseCode(event.code, t);
        if (closeReason) {
          writeTerminalLine(`[${nowTime()}] ${closeReason}`);
        }

        if (!shouldAutoReconnectByCloseCode(event.code)) {
          setInfo(
            closeReason
              ? copy.policyCloseNoReconnect.replace("{code}", String(event.code)).replace("{reason}", closeReason)
              : copy.connectionClosedNoReconnect.replace("{code}", String(event.code)),
          );
          return;
        }

        const reconnectCount = autoReconnectCountRef.current;
        if (reconnectCount >= 3) {
          setError(copy.reconnectExceeded);
          return;
        }

        const delay = (reconnectCount + 1) * 1500;
        autoReconnectCountRef.current = reconnectCount + 1;
        setInfo(copy.autoReconnecting.replace("{seconds}", String(Math.round(delay / 1000))).replace("{count}", String(autoReconnectCountRef.current)));
        clearReconnectTimer();
        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectTimerRef.current = null;
          if (connectAttemptRef.current !== attempt || !allowAutoReconnectRef.current) {
            return;
          }
          connectRef.current(uuid);
        }, delay);
      };

      ws.onerror = () => {
        if (attempt !== connectAttemptRef.current) {
          return;
        }

        setStatus("error");
        setError(copy.connectionFailed);
        writeTerminalLine(`[${nowTime()}] ${copy.connectionErrorLog}`);
      };
    },
    [clearConnectTimeout, clearHeartbeat, clearReconnectTimer, clearResizeDebounce, copy, loadAuditLogs, sendResizeFrame, settings.allow_terminal_access, t, writeTerminal, writeTerminalLine],
  );

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const sendCommand = useCallback(() => {
    const normalizedCommand = normalizeCommandInput(command).trim();
    if (!normalizedCommand) {
      return;
    }

    const sent = sendBinary(`${normalizedCommand}\r`);
    if (sent) {
      setCommand("");
    }
  }, [command, sendBinary]);

  const refreshClients = useCallback(async () => {
    setClientsLoading(true);

    try {
      const normalized = await fetchAllClientBriefs();
      setClients(normalized);

      const currentSelectedUuid = selectedUuidRef.current;

      if (normalized.length === 0) {
        if (currentSelectedUuid) {
          disconnect("idle");
          setInfo(copy.noNodesAvailable);
        }
        setSelectedUuid("");
      } else if (!normalized.some((item) => item.uuid === currentSelectedUuid)) {
        setSelectedUuid(normalized[0].uuid);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.loadClientsFailed);
    } finally {
      setClientsLoading(false);
    }
  }, [copy.loadClientsFailed, copy.noNodesAvailable, disconnect]);

  // 同 connectRef：refreshClients 依赖 copy（随语言变化），挂载 effect 必须走 ref，
  // 否则切语言时挂载 effect 重跑，cleanup 调 disconnect() 杀掉当前 WS 再重连（review-P0 #6）。
  useEffect(() => {
    refreshClientsRef.current = refreshClients;
  }, [refreshClients]);

  useEffect(() => {
    const host = terminalHostRef.current;
    if (!host) {
      return;
    }

    const term = new XTerm({
      cursorBlink: true,
      scrollback: 5000,
      convertEol: true,
      fontFamily: "'Cascadia Mono', 'Noto Sans SC', monospace",
      fontSize: 14,
      lineHeight: 1.45,
      theme: {
        background: "#071120",
        foreground: "#e2e8f0",
        cursor: "#f8fafc",
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);
    term.focus();

    terminalRef.current = term;
    fitAddonRef.current = fitAddon;

    fitAddon.fit();

    const onData = term.onData((data) => {
      void sendBinaryRef.current(data);
    });

    const onHostClick = () => {
      term.focus();
    };
    host.addEventListener("click", onHostClick);

    return () => {
      onData.dispose();
      host.removeEventListener("click", onHostClick);
      fitAddonRef.current = null;
      terminalRef.current = null;
      term.dispose();
    };
  }, []);

  useEffect(() => {
    return () => {
      clearReconnectTimer();
      clearConnectTimeout();
      clearResizeDebounce();
    };
  }, [clearConnectTimeout, clearReconnectTimer, clearResizeDebounce]);

  useEffect(() => {
    const queryUuid = new URLSearchParams(window.location.search).get("uuid") || "";
    if (queryUuid) {
      setSelectedUuid(queryUuid);
    }

    void refreshClientsRef.current();

    return () => {
      disconnect();
    };
    // refreshClients 走 ref：它依赖 copy（随语言变化），放进依赖数组会让本 effect
    // 在切语言时重跑，cleanup 调 disconnect() 杀掉当前 WS（review-P0 #6）。
    // disconnect 的依赖全是稳定 useCallback（空依赖），不会随语言/打字变化。
  }, [disconnect]);

  // 自动连接：只在「节点切换 / 权限变化 / loading 完成」时触发。
  // 关键：必须走 connectRef.current，而不是 connect 本身。否则 connect 闭包里捕获的
  // loadAuditLogs（依赖 auditKeyword，打字即变）和 copy（依赖 t，切语言即变）每次变化
  // 都会让 connect 重建，进而触发本 effect 重跑 → 杀掉当前远端 WS 重连，
  // 导致用户在「审计关键词」框打字或切语言时终端会话被反复中断、PTY 上下文丢失（review-P0 #6）。
  useEffect(() => {
    if (settingsLoading || clientsLoading || !selectedUuid || !settings.allow_terminal_access) {
      return;
    }

    connectRef.current(selectedUuid);
    // 故意不把 connect / loadAuditLogs 放进依赖数组：那是触发重连的来源，不是我们要的。
  }, [clientsLoading, selectedUuid, settings.allow_terminal_access, settingsLoading]);

  useEffect(() => {
    if (clientsLoading || !selectedUuid) {
      return;
    }

    void loadAuditLogs();
  }, [clientsLoading, loadAuditLogs, selectedUuid]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        terminalRef.current?.clear();
        setInfo(copy.terminalClearSuccess);
        return;
      }

      if (key === "c") {
        const target = event.target as HTMLElement | null;
        const typing = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
        if (!typing && status === "connected") {
          event.preventDefault();
          const sent = sendBinary(String.fromCharCode(3));
          if (sent) {
            setInfo(copy.ctrlCSent);
          }
        }
      }
    };

    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
    };
  }, [copy.ctrlCSent, copy.terminalClearSuccess, sendBinary, status]);

  useEffect(() => {
    const handler = () => {
      clearResizeDebounce();
      resizeDebounceRef.current = window.setTimeout(() => {
        resizeDebounceRef.current = null;
        sendResizeFrame();
      }, 80);
    };

    window.addEventListener("resize", handler);
    return () => {
      window.removeEventListener("resize", handler);
      clearResizeDebounce();
    };
  }, [clearResizeDebounce, sendResizeFrame]);

  async function copyOutput() {
    try {
      const term = terminalRef.current;
      if (!term) {
        setError(copy.terminalNotInitialized);
        return;
      }

      term.selectAll();
      const text = term.getSelection();
      term.clearSelection();
      await navigator.clipboard.writeText(text);
      setInfo(copy.copySuccess);
    } catch {
      setError(copy.copyFailed);
    }
  }

  async function pasteAndSend() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        setInfo(copy.clipboardEmpty);
        return;
      }

      const sent = sendBinary(`${normalizeCommandInput(text).replace(/\r?\n/g, "\r")}`);
      if (sent) {
        setInfo(copy.pasteSuccess.replace("{length}", String(text.length)));
      }
    } catch {
      setError(copy.pasteFailed);
    }
  }

  const targetNodeFieldId = "terminal-target-node";
  const commandFieldId = "terminal-command-input";
  const auditKeywordFieldId = "terminal-audit-keyword";

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.terminalHeader}</div>
            <CardTitle className="mt-2 text-3xl">{copy.terminalTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.terminalSubtitle}</CardDescription>
          </div>
          <Badge className={statusBadgeClass(status)}>{statusLabel(status, t)}</Badge>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
          <div className="grid gap-2 text-sm">
            <label htmlFor={targetNodeFieldId} className="font-medium text-muted-foreground">{copy.targetNode}</label>
            <select id={targetNodeFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={selectedUuid} onChange={(event) => setSelectedUuid(event.target.value)} disabled={clientsLoading || clients.length === 0}>
              {clients.length === 0 ? <option value="">{copy.noAvailableNodes}</option> : null}
              {clients.map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {item.name} ({item.uuid.slice(0, 8)})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.currentNode}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{selectedClientName}</div>
            <div className="mt-1 text-xs text-muted-foreground">{copy.connectTime}：{connectedAt || "-"}</div>
          </div>

          <div className="grid gap-2 sm:flex sm:flex-wrap md:col-span-2">
            <Button type="button" className="w-full sm:w-auto" onClick={() => connect(selectedUuid)} disabled={!settings.allow_terminal_access || !selectedUuid || clientsLoading}>
              <PlugZap className="h-4 w-4" />
              {status === "connected" ? copy.reconnect : copy.connect}
            </Button>
            <Button variant="outline" type="button" className="w-full sm:w-auto" onClick={() => disconnect()}>
              {copy.disconnect}
            </Button>
            <Button variant="outline" type="button" className="w-full sm:w-auto" onClick={() => void refreshClients()} disabled={clientsLoading}>
              <RefreshCw className="h-4 w-4" />
              {copy.refreshNodes}
            </Button>
            <Button
              variant="outline"
              type="button"
              className="w-full sm:w-auto"
              onClick={() => {
                terminalRef.current?.clear();
                setInfo(copy.terminalClearSuccess);
              }}
            >
              <Trash2 className="h-4 w-4" />
              {copy.clearOutput}
            </Button>
            <Button variant="outline" type="button" className="w-full sm:w-auto" onClick={() => sendBinary(String.fromCharCode(3))} disabled={status !== "connected"}>
              {copy.sendCtrlC}
            </Button>
          </div>

          <div className="text-sm text-muted-foreground md:col-span-2">{copy.shortcuts}</div>
        </CardContent>
      </Card>

      {!settings.allow_terminal_access ? <AlertBanner variant="warning">{copy.terminalDisabled}</AlertBanner> : null}
      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {info ? <AlertBanner variant="info">{info}</AlertBanner> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <TerminalSquare className="h-4 w-4" />
              {copy.consoleHeader}
            </div>
            <CardTitle className="text-xl">{copy.consoleTitle}</CardTitle>
            <CardDescription>{copy.consoleDescription}</CardDescription>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button variant="outline" size="sm" type="button" className="w-full sm:w-auto" onClick={copyOutput}>
              <Copy className="h-4 w-4" />
              {copy.copyOutput}
            </Button>
            <Button variant="outline" size="sm" type="button" className="w-full sm:w-auto" onClick={pasteAndSend} disabled={status !== "connected"}>
              {copy.pasteAndSend}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="overflow-x-auto rounded-3xl border border-border/60 bg-[#071120] p-3 shadow-inner">
            <div className="min-w-[560px]">
              <div ref={terminalHostRef} className="h-[360px] w-full sm:h-[420px]" />
            </div>
          </div>

          <div className="sticky bottom-0 z-10 grid gap-3 rounded-2xl bg-background/95 p-3 backdrop-blur sm:grid-cols-[minmax(0,1fr)_auto]">
            <input
              id={commandFieldId}
              aria-label={copy.send}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              value={command}
              onChange={(event) => setCommand(normalizeCommandInput(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  sendCommand();
                }
              }}
              placeholder={copy.placeholder}
            />
            <Button type="button" className="w-full sm:w-auto" onClick={sendCommand} disabled={status !== "connected" || !command.trim()}>
              {copy.send}
            </Button>
          </div>
        </CardContent>
      </Card>

      <TerminalAuditSection
        copy={copy}
        auditKeywordFieldId={auditKeywordFieldId}
        selectedClientName={selectedClientName}
        selectedUuid={selectedUuid}
        auditKeyword={auditKeyword}
        setAuditKeyword={setAuditKeyword}
        loadAuditLogs={loadAuditLogs}
        selectedAuditLog={selectedAuditLog}
        selectedAuditId={selectedAuditId}
        setSelectedAuditId={setSelectedAuditId}
        auditLogs={auditLogs}
        auditLoading={auditLoading}
        auditError={auditError}
      />
    </div>
  );
}
