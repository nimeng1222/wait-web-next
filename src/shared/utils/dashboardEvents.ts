// 仪表盘推送事件的轻量分发器。
//
// 后端在 agent 上报 / 上下线变化时，通过 /api/rpc2 WebSocket 推送 JSON-RPC
// notification（method = "dashboard:update"，无 id），其 params 就是全量状态
// 快照（形状与 common:getNodesLatestStatus 响应一致，后端已做 250ms 合并节流）。
// rpc2.ts 的 onMessage 收到任意帧后会回调到这里；RpcProvider 识别到
// dashboard:update 后把 params 透传给本事件的订阅者，useHomeNodes 等据此
// 直接应用快照（无需再发起全量 refetch）。
//
// 用一个模块级 emitter 而非 React Context：推送是高频、跨页面的全局信号，
// emitter 解耦更干净，订阅者也不必都挂在 RpcProvider 树下。

/** dashboard:update notification 的 params：全量状态快照（Record<uuid, 状态记录>）。 */
export type DashboardSnapshot = Record<string, Record<string, unknown>>;

type DashboardUpdateListener = (snapshot?: DashboardSnapshot) => void;

const listeners = new Set<DashboardUpdateListener>();
const incidentListeners = new Set<() => void>();
// review-2026-11-30 P2-22: notify live-freshness subscribers whenever any inbound WS message
// (including rpc.ping pong) proves the RPC2 link is alive.
const rpcAliveListeners = new Set<() => void>();

/** 订阅仪表盘刷新事件。返回取消订阅的函数。 */
export function subscribeDashboardUpdate(listener: DashboardUpdateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 触发一次仪表盘刷新通知（由 RpcProvider 在收到 dashboard:update 帧时调用，透传帧的 params 快照）。 */
export function emitDashboardUpdate(snapshot?: DashboardSnapshot): void {
  // 拷贝一份再遍历，避免回调中取消订阅导致 Set 在迭代中被修改。
  const subscribers = [...listeners];
  for (const listener of subscribers) {
    try {
      listener(snapshot);
    } catch {
      // 单个订阅者出错不应影响其它订阅者；错误由订阅者自己的 effect boundary 处理。
    }
  }
}

/** 判断一帧是否是 dashboard:update notification（供 rpc2.ts / RpcProvider 复用）。 */
export function isDashboardUpdateNotification(data: unknown): boolean {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  return (data as Record<string, unknown>)["method"] === "dashboard:update";
}

/** 仅测试用：清空所有订阅者，保证测试间隔离。 */
export function __clearDashboardSubscribersForTest(): void {
  listeners.clear();
  incidentListeners.clear();
  rpcAliveListeners.clear();
}

export function subscribeRpcAlive(listener: () => void): () => void {
  rpcAliveListeners.add(listener);
  return () => {
    rpcAliveListeners.delete(listener);
  };
}

export function emitRpcAlive(): void {
  for (const listener of [...rpcAliveListeners]) {
    try {
      listener();
    } catch {
      /* isolate page listeners */
    }
  }
}

export function subscribeIncidentChanged(listener: () => void): () => void {
  incidentListeners.add(listener);
  return () => incidentListeners.delete(listener);
}

export function emitIncidentChanged(): void {
  for (const listener of [...incidentListeners]) {
    try { listener(); } catch { /* isolate page listeners */ }
  }
}
