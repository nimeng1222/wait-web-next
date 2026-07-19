// 节点静态元数据（NodeBasicInfo）的映射与引用复用合并。
//
// 节点列表 15s 轮询一次，元数据慢变化；逐字段比较后复用未变化节点的旧对象
// 引用，避免下游 memo 组件因引用变化而无效重渲染。

import type { NodeBasicInfo } from "../types";

/** 把后端节点记录映射成前端 NodeBasicInfo。 */
export function mapNodeBasicInfo(node: Record<string, unknown>): NodeBasicInfo {
  return {
    uuid: String(node.uuid ?? ""),
    name: String(node.name ?? ""),
    cpu_name: String(node.cpu_name ?? ""),
    virtualization: String(node.virtualization ?? ""),
    arch: String(node.arch ?? ""),
    cpu_cores: Number(node.cpu_cores ?? 0),
    os: String(node.os ?? ""),
    kernel_version: String(node.kernel_version ?? ""),
    gpu_name: String(node.gpu_name ?? ""),
    region: String(node.region ?? ""),
    mem_total: Number(node.mem_total ?? 0),
    swap_total: Number(node.swap_total ?? 0),
    disk_total: Number(node.disk_total ?? 0),
    version: String(node.version ?? ""),
    weight: Number(node.weight ?? 0),
    price: Number(node.price ?? 0),
    tags: String(node.tags ?? ""),
    billing_cycle: Number(node.billing_cycle ?? 0),
    currency: String(node.currency ?? ""),
    group: String(node.group ?? ""),
    public_remark: String(node.public_remark ?? ""),
    traffic_limit: Number(node.traffic_limit ?? 0),
    traffic_limit_type: node.traffic_limit_type as NodeBasicInfo["traffic_limit_type"],
    traffic_reset_type: (typeof node.traffic_reset_type === "string" ? node.traffic_reset_type : "none") as NodeBasicInfo["traffic_reset_type"],
    purchase_date: typeof node.purchase_date === "string" ? node.purchase_date : null,
    expired_at: String(node.expired_at ?? ""),
    created_at: String(node.created_at ?? ""),
    updated_at: String(node.updated_at ?? ""),
    ipv4: typeof node.ipv4 === "string" ? node.ipv4 : undefined,
    ipv6: typeof node.ipv6 === "string" ? node.ipv6 : undefined,
  };
}

/**
 * NodeBasicInfo 字段级相等判断。
 * mapNodeBasicInfo 产出的字段集固定，逐字段浅比较即可。
 */
export function nodeBasicInfoEqual(prevNode: NodeBasicInfo, nextNode: NodeBasicInfo): boolean {
  const keys = Object.keys(prevNode) as Array<keyof NodeBasicInfo>;
  return keys.length === Object.keys(nextNode).length && keys.every((key) => prevNode[key] === nextNode[key]);
}

/**
 * 合并节点列表：按 uuid 对齐，字段未变的节点复用旧对象引用；
 * 列表内容（含顺序）完全一致时直接返回 prev，调用方据此跳过 setState。
 */
export function mergeNodeList(
  prev: NodeBasicInfo[],
  result: Record<string, Record<string, unknown>>,
): NodeBasicInfo[] {
  const prevByUuid = new Map(prev.map((node) => [node.uuid, node]));
  let changed = Object.keys(result).length !== prev.length;

  const list = Object.values(result).map((raw) => {
    const mapped = mapNodeBasicInfo(raw);
    const old = prevByUuid.get(mapped.uuid);
    if (old && nodeBasicInfoEqual(old, mapped)) {
      return old;
    }
    changed = true;
    return mapped;
  });

  // 全部复用但顺序不同也算变化。
  if (!changed && list.some((node, index) => node !== prev[index])) {
    changed = true;
  }

  return changed ? list : prev;
}
