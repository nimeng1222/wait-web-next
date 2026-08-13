import {
  asJsonRequest,
  expectArray,
  expectNumber,
  expectRecord,
  expectString,
  optionalString,
  requestJson,
  requestJsonWithHeaders,
} from "@/shared/utils/http";
import type { AdminClient, AdminClientListPage, NewClientResponse } from "./types";

type FetchAdminClientsOptions = {
  page?: number;
  limit?: number;
  keyword?: string;
};

function parseCountHeader(value: string | null, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseAdminClient(value: unknown): AdminClient {
  const record = expectRecord(value, "Expected admin client object");
  return {
    uuid: expectString(record.uuid, "Expected client uuid"),
    name: expectString(record.name, "Expected client name"),
    cpu_name: expectString(record.cpu_name, "Expected client cpu_name"),
    virtualization: expectString(record.virtualization, "Expected client virtualization"),
    arch: expectString(record.arch, "Expected client arch"),
    cpu_cores: expectNumber(record.cpu_cores, "Expected client cpu_cores"),
    os: expectString(record.os, "Expected client os"),
    gpu_name: expectString(record.gpu_name, "Expected client gpu_name"),
    ipv4: expectString(record.ipv4, "Expected client ipv4"),
    ipv6: expectString(record.ipv6, "Expected client ipv6"),
    region: expectString(record.region, "Expected client region"),
    mem_total: expectNumber(record.mem_total, "Expected client mem_total"),
    swap_total: expectNumber(record.swap_total, "Expected client swap_total"),
    disk_total: expectNumber(record.disk_total, "Expected client disk_total"),
    version: expectString(record.version, "Expected client version"),
    weight: expectNumber(record.weight, "Expected client weight"),
    price: expectNumber(record.price, "Expected client price"),
    remark: optionalString(record.remark),
    public_remark: expectString(record.public_remark, "Expected client public_remark"),
    group: optionalString(record.group),
    billing_cycle: expectNumber(record.billing_cycle, "Expected client billing_cycle"),
    currency: expectString(record.currency, "Expected client currency"),
    purchase_date: record.purchase_date === null ? null : optionalString(record.purchase_date),
    expired_at: record.expired_at === null ? null : (optionalString(record.expired_at) ?? null),
    created_at: expectString(record.created_at, "Expected client created_at"),
    updated_at: expectString(record.updated_at, "Expected client updated_at"),
    tags: optionalString(record.tags),
    traffic_limit: expectNumber(record.traffic_limit, "Expected client traffic_limit"),
    traffic_limit_type: expectString(record.traffic_limit_type, "Expected client traffic_limit_type") as AdminClient["traffic_limit_type"],
    traffic_reset_type: (optionalString(record.traffic_reset_type) || "none") as AdminClient["traffic_reset_type"],
  };
}

function parseNewClientResponse(value: unknown): NewClientResponse {
  const record = expectRecord(value, "Expected new client response object");
  return {
    status: expectString(record.status, "Expected client response status"),
    uuid: expectString(record.uuid, "Expected client response uuid"),
    token: expectString(record.token, "Expected client response token"),
    message: optionalString(record.message),
  };
}

function parseTokenResponse(value: unknown) {
  const record = expectRecord(value, "Expected token response object");
  return { token: expectString(record.token, "Expected token response token") };
}

function parseStatusResponse(value: unknown) {
  const record = expectRecord(value, "Expected status response object");
  return { status: expectString(record.status, "Expected status response status") };
}

export async function fetchAdminClients(options: FetchAdminClientsOptions = {}, signal?: AbortSignal): Promise<AdminClientListPage> {
  const params = new URLSearchParams();
  if (options.page && options.page > 0) {
    params.set("page", String(options.page));
  }
  if (options.limit && options.limit > 0) {
    params.set("limit", String(options.limit));
  }
  if (options.keyword?.trim()) {
    params.set("keyword", options.keyword.trim());
  }

  const url = params.size > 0 ? `/api/admin/client/list?${params.toString()}` : "/api/admin/client/list";
  // review M3：原实现用裸 fetch 绕过统一 401 兜底，改为 requestJsonWithHeaders
  // （需要读 X-Page / X-Total-Count 等 header，不能用普通 requestJson）。
  const { data, headers } = await requestJsonWithHeaders(url, { signal }, (body) =>
    expectArray(body, "Expected admin client list response"),
  );

  const items = data.map(parseAdminClient);
  const page = parseCountHeader(headers.get("X-Page"), options.page ?? 1);
  const limit = parseCountHeader(headers.get("X-Limit"), options.limit ?? items.length);
  const filteredTotal = parseCountHeader(headers.get("X-Total-Count"), items.length);
  const total = parseCountHeader(headers.get("X-Total-Unfiltered-Count"), filteredTotal);

  return { items, filteredTotal, total, page, limit };
}

export async function addAdminClient(name?: string) {
  return requestJson<NewClientResponse>(
    "/api/admin/client/add",
    asJsonRequest(name?.trim() ? { name: name.trim() } : {}, { method: "POST" }),
    parseNewClientResponse,
  );
}

export async function removeAdminClient(uuid: string) {
  return requestJson<Record<string, unknown>>(`/api/admin/client/${uuid}/remove`, {
    method: "POST",
  });
}

export async function forceRemoveAdminClient(uuid: string, reason: string, confirmPhrase: string) {
  return requestJson<Record<string, unknown>>(
    `/api/admin/client/${uuid}/force-remove`,
    asJsonRequest({ reason, confirm_phrase: confirmPhrase }, { method: "POST" }),
  );
}

/**
 * 重置该 client 的 agent token 并返回新的明文值（仅此一次）。
 *
 * 名字不叫 fetch 是因为它并不是读取：库里只存 token 的 sha256，面板拿不回原值，
 * 所以"查看 token"在实现上必然是"重置并返回新值"。后端也已从 GET 改成 POST ——
 * GET 会被 CSRF 中间件豁免，且任何幂等重放都会静默轮换掉线上 agent 的凭证。
 * review-2026-07-26 P1-1
 */
export async function resetAdminClientToken(uuid: string) {
  return requestJson<{ token: string }>(
    `/api/admin/client/${uuid}/token/reset`,
    asJsonRequest({}, { method: "POST" }),
    parseTokenResponse,
  );
}

export async function editAdminClient(uuid: string, updates: Record<string, unknown>) {
  return requestJson<{ status: string }>(
    `/api/admin/client/${uuid}/edit`,
    asJsonRequest(updates, { method: "POST" }),
    parseStatusResponse,
  );
}
