import type { LogFilters } from "./types";

export const emptyLogFilters: LogFilters = {
  msg_type: "",
  uuid: "",
  keyword: "",
};

export function normalizeLogFilters(filters: Partial<LogFilters>): LogFilters {
  return {
    msg_type: (filters.msg_type ?? "").trim(),
    uuid: (filters.uuid ?? "").trim(),
    keyword: (filters.keyword ?? "").trim(),
  };
}

export function sameLogFilters(left: LogFilters, right: LogFilters) {
  return left.msg_type === right.msg_type && left.uuid === right.uuid && left.keyword === right.keyword;
}

export function parseLogFiltersFromSearchParams(searchParams: URLSearchParams): LogFilters {
  return normalizeLogFilters({
    msg_type: searchParams.get("msg_type") ?? "",
    uuid: searchParams.get("uuid") ?? "",
    keyword: searchParams.get("keyword") ?? "",
  });
}

export function buildLogSearchParams(filters: Partial<LogFilters>) {
  const normalized = normalizeLogFilters(filters);
  const searchParams = new URLSearchParams();

  if (normalized.msg_type) {
    searchParams.set("msg_type", normalized.msg_type);
  }
  if (normalized.uuid) {
    searchParams.set("uuid", normalized.uuid);
  }
  if (normalized.keyword) {
    searchParams.set("keyword", normalized.keyword);
  }

  return searchParams;
}

export function buildLogsPath(filters: Partial<LogFilters>) {
  const query = buildLogSearchParams(filters).toString();
  return query ? `/admin/logs?${query}` : "/admin/logs";
}
