import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { RPC2Client, RPC2ConnectionState, type RPC2CallOptions, type RPC2ConnectionStateType } from "@/shared/utils/rpc2";
import { emitDashboardUpdate, isDashboardUpdateNotification } from "@/shared/utils/dashboardEvents";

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
  const clientRef = useRef<RPC2Client | null>(null);
  const [connectionState, setConnectionState] = useState<RPC2ConnectionStateType>(
    RPC2ConnectionState.DISCONNECTED,
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);

  if (!clientRef.current) {
    clientRef.current = new RPC2Client("/api/rpc2", { autoConnect: true });
  }

  useEffect(() => {
    const client = clientRef.current!;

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
        // 服务端推送的 dashboard:update notification → 把 params（全量状态快照）
        // 透传给订阅者（useHomeNodes 等），订阅者直接应用快照，无需全量 refetch。
        if (isDashboardUpdateNotification(data)) {
          const params = (data as Record<string, unknown>).params;
          emitDashboardUpdate(
            typeof params === "object" && params !== null
              ? (params as Record<string, Record<string, unknown>>)
              : undefined,
          );
        }
      },
    });

    setConnectionState(client.state);

    return () => {
      client.disconnect();
    };
  }, []);

  // call 用 useCallback + 空依赖稳定引用（review-P1 #27）。
  // 原实现把 call 放在 useMemo([connectionState, connectionError]) 里，连接抖动时
  // call 引用每次变 → 下游 useHomeNodes 的 refreshNodes/refreshLiveData 重建 →
  // init effect 重跑 → 每次抖动都重新拉全量数据。
  // client 本身是 ref（整个组件生命周期固定），所以依赖空数组是安全的。
  const call = useCallback<RpcContextValue["call"]>(
    (method, params, options) => clientRef.current!.call(method, params, options),
    [],
  );

  const value = useMemo<RpcContextValue>(() => {
    const client = clientRef.current!;

    return {
      client,
      connectionState,
      connectionError,
      call,
    };
  }, [connectionError, connectionState, call]);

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
