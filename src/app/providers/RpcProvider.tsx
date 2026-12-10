import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { RPC2Client, RPC2ConnectionState, type RPC2CallOptions, type RPC2ConnectionStateType } from "@/shared/utils/rpc2";
import { emitDashboardUpdate, emitIncidentChanged, emitRpcAlive, isDashboardUpdateNotification } from "@/shared/utils/dashboardEvents";
import { useAppState } from "./AppStateProvider";

type RpcContextValue = {
  client: RPC2Client;
  connectionState: RPC2ConnectionStateType;
  connectionError: string | null;
  call: <TParams = unknown, TResult = unknown>(
    method: string,
    params?: TParams,
    options?: RPC2CallOptions,
  ) => Promise<TResult>;
};

const RpcContext = createContext<RpcContextValue | undefined>(undefined);

export function RpcProvider({ children }: PropsWithChildren) {
  const { publicInfo, session, sessionLoading } = useAppState();
  // review-2026-11-30 N18: construct with autoConnect: false so React StrictMode
  // render-phase double-invocation does not leak an orphaned WebSocket before effects mount.
  const [client] = useState(() => new RPC2Client("/api/rpc2", { autoConnect: false }));
  const [connectionState, setConnectionState] = useState<RPC2ConnectionStateType>(() => client.state);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // review-2026-12-10 W-L1: fail closed while /api/public is loading or failed, and avoid
  // opening premature unauthenticated WebSocket connections on private sites.
  const canConnect =
    publicInfo !== null &&
    (!publicInfo.private_site || (!sessionLoading && session.logged_in));

  useEffect(() => {
    if (!canConnect) {
      client.disconnect();
      return undefined;
    }

    client.setEventListeners({
      onConnect: () => {
        setConnectionState(RPC2ConnectionState.CONNECTED);
        setConnectionError(null);
      },
      onDisconnect: (event) => {
        setConnectionState(RPC2ConnectionState.DISCONNECTED);
        if (event.code === 1000 || event.code === 1001) {
          setConnectionError(null);
          return;
        }
        setConnectionError(event.message);
      },
      onReconnecting: () => setConnectionState(RPC2ConnectionState.RECONNECTING),
      onError: (error) => {
        setConnectionState(RPC2ConnectionState.ERROR);
        setConnectionError(error.message);
      },
      onMessage: (data) => {
        // review-2026-11-30 P2-22: any inbound WS message (including rpc.ping pong) proves link health.
        emitRpcAlive();
        // 服务端推送的 dashboard:update notification → 把 params（全量状态快照）
        // 透传给订阅者（useHomeNodes 等），订阅者直接应用快照，无需全量 refetch。
        if (isDashboardUpdateNotification(data)) {
          const params = (data as Record<string, unknown>).params;
          emitDashboardUpdate(
            typeof params === "object" && params !== null
              ? (params as Record<string, Record<string, unknown>>)
              : undefined,
          );
          return;
        }
        if (typeof data === "object" && data !== null && (data as Record<string, unknown>).method === "incident:changed") {
          emitIncidentChanged();
        }
      },
    });

    // review-2026-11-30 N18: connect inside effect so mount/cleanup pairs cleanly in StrictMode.
    void client.connect().catch(() => {
      // Initial connection failure is already surfaced via onError; schedule backoff retry.
      client.scheduleReconnect();
    });

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        client.reconnectNow();
      }
    };
    const handleOnline = () => {
      client.reconnectNow();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      client.disconnect();
    };
  }, [canConnect, client]);

  // call 用 useCallback 保持稳定引用（review-P1 #27）：client 由 useState 惰性初始化、
  // 整个组件生命周期固定，故 [client] 依赖恒定，call 引用不会随连接状态抖动而变，
  // 下游 useHomeNodes 的 refresh* 不会被反复重建。
  const call = useCallback<RpcContextValue["call"]>(
    (method, params, options) => client.call(method, params, options),
    [client],
  );

  const exposedConnectionState = canConnect ? connectionState : RPC2ConnectionState.DISCONNECTED;
  const exposedConnectionError = canConnect ? connectionError : null;

  const value = useMemo<RpcContextValue>(
    () => ({
      client,
      connectionState: exposedConnectionState,
      connectionError: exposedConnectionError,
      call,
    }),
    [client, exposedConnectionError, exposedConnectionState, call],
  );

  return <RpcContext.Provider value={value}>{children}</RpcContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRpc() {
  const context = useContext(RpcContext);

  if (!context) {
    throw new Error("useRpc must be used within RpcProvider");
  }

  return context;
}
