// 仪表盘推送事件的轻量分发器。
//
// 后端在 agent 上报 / 上下线变化时，通过 /api/rpc2 WebSocket 推送 JSON-RPC
// notification（method = "dashboard:update"，无 id）。rpc2.ts 的 onMessage
// 收到任意帧后会回调到这里；RpcProvider 识别到 dashboard:update 后 emit 本事件，
// useHomeNodes 等订阅者据此刷新。
//
// 用一个模块级 emitter 而非 React Context：推送是高频、跨页面的全局信号，
// emitter 解耦更干净，订阅者也不必都挂在 RpcProvider 树下。

type DashboardUpdateListener = () => void;

const listeners = new Set<DashboardUpdateListener>();

/** 订阅仪表盘刷新事件。返回取消订阅的函数。 */
export function subscribeDashboardUpdate(listener: DashboardUpdateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 触发一次仪表盘刷新通知（由 RpcProvider 在收到 dashboard:update 帧时调用）。 */
export function emitDashboardUpdate(): void {
  // 拷贝一份再遍历，避免回调中取消订阅导致 Set 在迭代中被修改。
  const snapshot = [...listeners];
  for (const listener of snapshot) {
    try {
      listener();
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
}
