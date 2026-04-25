import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, PlugZap, RefreshCw, TerminalSquare, Trash2 } from "lucide-react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

import { withRequestDefaults } from "@/shared/utils/http";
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
    const response = await fetch(`/api/admin/client/list?page=${currentPage}&limit=${pageSize}`, withRequestDefaults());
    const body = await response.json();
    if (!response.ok) {
      throw new Error(response.statusText || "Failed to load clients");
    }

    const pageClients = Array.isArray(body)
      ? body.map((item) => ({ uuid: String(item.uuid ?? ""), name: String(item.name ?? item.uuid ?? "") }))
      : [];
    clients.push(...pageClients);

    const filteredTotalHeader = response.headers.get("X-Total-Count");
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
  const { lang } = useLang();
  const copy = useMemo(() => (
    lang === "zh"
      ? {
        statusIdle: "未连接",
        statusConnecting: "连接中",
        statusConnected: "已连接",
        statusClosed: "已断开",
        statusError: "连接错误",
        noSelection: "未选择",
        noAvailableNodes: "暂无可用节点",
        terminalNotConnected: "终端未连接",
        pleaseSelectNode: "请先选择一个节点",
        connectingLog: "正在连接",
        reconnectingLog: "正在重新连接",
        connectionEstablished: "连接已建立",
        connectionTimeout: "连接超时，准备重试",
        connectionClosed: "连接关闭",
        connectionClosedNoReconnect: "连接已关闭 (code={code})，不触发自动重连",
        policyCloseNoReconnect: "连接已关闭 (code={code})：{reason}，不触发自动重连",
        reconnectExceeded: "连接已断开，自动重连超过上限，请手动重试",
        autoReconnecting: "连接中断，{seconds}s 后自动重连 ({count}/3)",
        connectionFailed: "终端连接失败，请确认节点在线且有权限访问",
        connectionErrorLog: "连接错误",
        noNodesAvailable: "当前无可用节点，已断开终端连接",
        loadClientsFailed: "加载节点列表失败",
        terminalDisabled: "网页终端已在通用设置中关闭，当前页面不再建立新的终端连接。",
        terminalClearSuccess: "已清空终端输出",
        ctrlCSent: "已发送 Ctrl+C",
        terminalNotInitialized: "终端尚未初始化",
        copySuccess: "已复制终端输出",
        copyFailed: "复制失败，请检查浏览器剪贴板权限",
        clipboardEmpty: "剪贴板为空",
        pasteSuccess: "已发送剪贴板内容 ({length} chars)",
        pasteFailed: "读取剪贴板失败，请检查浏览器权限",
        terminalTitle: "终端",
        terminalSubtitle: "已接通桥接链路，当前保留重连、快捷键、剪贴板收发和协议消息兼容处理。",
        terminalHeader: "Terminal",
        targetNode: "目标节点",
        currentNode: "当前节点",
        connectTime: "连接时间",
        connect: "连接终端",
        reconnect: "重新连接",
        disconnect: "断开连接",
        refreshNodes: "刷新节点",
        clearOutput: "清空输出",
        sendCtrlC: "发送 Ctrl+C",
        shortcuts: "快捷键：Ctrl/Cmd+K 清屏，Ctrl/Cmd+C(非输入框焦点) 发送中断。支持复制输出、粘贴并发送。",
        consoleHeader: "Console",
        consoleTitle: "终端输出",
        consoleDescription: "切换到 xterm.js 终端渲染器，保留现有后端桥接协议与连接行为。",
        auditTitle: "终端审计回看",
        auditDescription: "查看当前节点最近的终端申请、建立和断开事件，直接在本页回看审计链路。",
        auditKeyword: "附加关键词",
        auditKeywordPlaceholder: "可按 terminal id、requester 或持续时间继续筛选",
        auditScope: "当前节点",
        auditRefresh: "刷新审计",
        auditOpenLogs: "打开日志页",
        auditOpenSelectedLog: "查看该条日志",
        auditLoading: "正在加载终端审计...",
        auditEmpty: "当前节点暂无终端审计记录",
        auditLoadFailed: "加载终端审计失败",
        auditDetailTitle: "审计详情",
        auditDetailDescription: "查看请求时间、请求来源和完整审计消息。",
        auditNoSelection: "请选择一条终端审计记录查看详情",
        auditTime: "时间",
        auditRequester: "操作人",
        auditIp: "来源 IP",
        auditMessage: "审计消息",
        copyOutput: "复制输出",
        pasteAndSend: "粘贴并发送",
        send: "发送",
        placeholder: "输入命令后按 Enter 发送",
      }
      : {
        statusIdle: "Not Connected",
        statusConnecting: "Connecting",
        statusConnected: "Connected",
        statusClosed: "Disconnected",
        statusError: "Connection Error",
        noSelection: "No Selection",
        noAvailableNodes: "No available nodes",
        terminalNotConnected: "Terminal not connected",
        pleaseSelectNode: "Please select a node first",
        connectingLog: "Connecting",
        reconnectingLog: "Reconnecting",
        connectionEstablished: "Connection established",
        connectionTimeout: "Connection timeout, preparing retry",
        connectionClosed: "Connection closed",
        connectionClosedNoReconnect: "Connection closed (code={code}), no auto-reconnect",
        policyCloseNoReconnect: "Connection closed (code={code}): {reason}, no auto-reconnect",
        reconnectExceeded: "Connection lost, auto-reconnect limit exceeded, please try again manually",
        autoReconnecting: "Connection lost, auto-reconnecting in {seconds}s ({count}/3)",
        connectionFailed: "Terminal connection failed, please verify the node is online and accessible",
        connectionErrorLog: "Connection error",
        noNodesAvailable: "No available nodes, terminal connection closed",
        loadClientsFailed: "Failed to load node list",
        terminalDisabled: "Web terminal access is disabled in general settings, so this page will not establish new terminal connections.",
        terminalClearSuccess: "Terminal output cleared",
        ctrlCSent: "Ctrl+C sent",
        terminalNotInitialized: "Terminal not initialized",
        copySuccess: "Terminal output copied",
        copyFailed: "Copy failed, please check browser clipboard permissions",
        clipboardEmpty: "Clipboard is empty",
        pasteSuccess: "Clipboard content sent ({length} chars)",
        pasteFailed: "Failed to read clipboard, please check browser permissions",
        terminalTitle: "Terminal",
        terminalSubtitle: "Bridge link connected, with reconnect, shortcut keys, clipboard send/receive, and protocol message handling.",
        terminalHeader: "Terminal",
        targetNode: "Target Node",
        currentNode: "Current Node",
        connectTime: "Connected at",
        connect: "Connect Terminal",
        reconnect: "Reconnect",
        disconnect: "Disconnect",
        refreshNodes: "Refresh Nodes",
        clearOutput: "Clear Output",
        sendCtrlC: "Send Ctrl+C",
        shortcuts: "Shortcuts: Ctrl/Cmd+K to clear screen, Ctrl/Cmd+C (outside input) to send interrupt. Supports copy output, paste and send.",
        consoleHeader: "Console",
        consoleTitle: "Terminal Output",
        consoleDescription: "Switched to xterm.js terminal renderer, preserving existing backend bridge protocol and connection behavior.",
        auditTitle: "Terminal Audit Review",
        auditDescription: "Review recent terminal request, establish, and disconnect events for the current node without leaving this page.",
        auditKeyword: "Extra Keyword",
        auditKeywordPlaceholder: "Filter further by terminal id, requester, or duration",
        auditScope: "Current Node",
        auditRefresh: "Refresh Audit",
        auditOpenLogs: "Open Logs Page",
        auditOpenSelectedLog: "Open Selected Log",
        auditLoading: "Loading terminal audit logs...",
        auditEmpty: "No terminal audit logs for the current node",
        auditLoadFailed: "Failed to load terminal audit logs",
        auditDetailTitle: "Audit Detail",
        auditDetailDescription: "Inspect request time, source IP, and the full audit message.",
        auditNoSelection: "Select a terminal audit record to view details",
        auditTime: "Time",
        auditRequester: "Requester",
        auditIp: "Source IP",
        auditMessage: "Audit Message",
        copyOutput: "Copy Output",
        pasteAndSend: "Paste & Send",
        send: "Send",
        placeholder: "Type a command and press Enter to send",
      }
  ), [lang]);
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

              writeTerminalLine(`[${nowTime()}] [system] ${JSON.stringify(payload)}`);
              return;
            } catch {
              // fallback to raw text
            }
          }

          writeTerminal(text);
          return;
        }

        if (event.data instanceof ArrayBuffer) {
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

        const closeReason = describeTerminalCloseCode(event.code, lang);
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
    [clearConnectTimeout, clearHeartbeat, clearReconnectTimer, clearResizeDebounce, copy, lang, loadAuditLogs, sendResizeFrame, settings.allow_terminal_access, writeTerminal, writeTerminalLine],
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
      void sendBinary(data);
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
  }, [sendBinary]);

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

    void refreshClients();

    return () => {
      disconnect();
    };
  }, [disconnect, refreshClients]);

  useEffect(() => {
    if (settingsLoading || clientsLoading || !selectedUuid || !settings.allow_terminal_access) {
      return;
    }

    connect(selectedUuid);
  }, [clientsLoading, connect, selectedUuid, settings.allow_terminal_access, settingsLoading]);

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
          <Badge className={statusBadgeClass(status)}>{statusLabel(status, lang)}</Badge>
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

      {!settings.allow_terminal_access ? <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">{copy.terminalDisabled}</div> : null}
      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {info ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{info}</div> : null}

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
