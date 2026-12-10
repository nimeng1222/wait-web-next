export interface ApiEnvelope<T> {
  status: string;
  message?: string;
  data: T;
}

export type Validator<T> = (value: unknown) => T;

export class ApiError extends Error {
  status: number;
  body?: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export class ApiResponseError extends Error {
  body?: unknown;

  constructor(message: string, body?: unknown) {
    super(message);
    this.name = "ApiResponseError";
    this.body = body;
  }
}

const csrfCookieName = "csrf_token";
const csrfHeaderName = "X-CSRF-Token";

async function readBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();
  return text || null;
}

function getCookieValue(name: string) {
  if (typeof document === "undefined") {
    return "";
  }
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  if (!match) {
    return "";
  }
  // review-2026-12-10 W-L1: guard malformed percent-encoding so a corrupted cookie cannot throw URIError.
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}

function isUnsafeMethod(method: string | undefined) {
  const normalized = (method ?? "GET").toUpperCase();
  return !["GET", "HEAD", "OPTIONS", "TRACE"].includes(normalized);
}

function withDefaults(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);
  const bodyIsFormData = typeof FormData !== "undefined" && init.body instanceof FormData;

  if (init.body !== undefined && !bodyIsFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (isUnsafeMethod(init.method)) {
    const csrfToken = getCookieValue(csrfCookieName);
    if (csrfToken && !headers.has(csrfHeaderName)) {
      headers.set(csrfHeaderName, csrfToken);
    }
  }

  return {
    credentials: "include",
    ...init,
    headers,
  };
}

export function getErrorMessage(body: unknown, fallback = "Request failed") {
  if (body && typeof body === "object" && "message" in body && typeof body.message === "string") {
    return body.message;
  }

  if (typeof body === "string" && body.trim()) {
    return body;
  }

  return fallback;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function expectRecord(value: unknown, message = "Expected object response") {
  if (!isRecord(value)) {
    throw new ApiResponseError(message, value);
  }
  return value;
}

export function expectString(value: unknown, message = "Expected string value") {
  if (typeof value !== "string") {
    throw new ApiResponseError(message, value);
  }
  return value;
}

export function expectNumber(value: unknown, message = "Expected numeric value") {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ApiResponseError(message, value);
  }
  return value;
}

export function expectBoolean(value: unknown, message = "Expected boolean value") {
  if (typeof value !== "boolean") {
    throw new ApiResponseError(message, value);
  }
  return value;
}

export function expectArray(value: unknown, message = "Expected array response") {
  if (!Array.isArray(value)) {
    throw new ApiResponseError(message, value);
  }
  return value;
}

export function optionalString(value: unknown) {
  return value === undefined || value === null ? undefined : expectString(value);
}

export function optionalBoolean(value: unknown) {
  return value === undefined || value === null ? undefined : expectBoolean(value);
}

export function optionalNumber(value: unknown) {
  return value === undefined || value === null ? undefined : expectNumber(value);
}

export function validateWith<T>(value: unknown, validator?: Validator<T>) {
  if (!validator) {
    // 未提供 validator 时响应未经运行时校验（review-fix Q-L2）。开发期告警帮助定位遗漏；
    // 生产构建中 import.meta.env.DEV 会被 vite 静态替换为 false，此分支零开销。
    if (import.meta.env.DEV) {
      console.warn("[http] validateWith called without a validator; response is not runtime-validated");
    }
    return value as T;
  }
  return validator(value);
}

export async function requestJson<T>(input: string, init: RequestInit = {}, validator?: Validator<T>): Promise<T> {
  const response = await fetch(input, withDefaults(init));
  const body = await readBody(response);

  if (!response.ok) {
    throw await buildApiError(input, response, body);
  }

  return validateWith(body, validator);
}

// buildApiError 统一处理非 2xx 响应：先触发 401 全局兜底（与原 requestJson 行为一致），
// 再构造 ApiError 抛出。供 requestJson / requestRaw / requestJsonWithHeaders 共用，
// 避免裸 fetch 调用点漏掉 401 自动登录兜底（review M3）。
async function buildApiError(input: string, response: Response, body: unknown): Promise<ApiError> {
  // 401 统一拦截（review-P1 #35）：session 过期后 API 返回 401，但原本各 hook 只显示
  // "Request failed"，用户不会自动跳登录页。这里 dispatch 一个全局事件，
  // AppStateProvider 监听后 refreshSession()，session 变 guest 触发 AdminLayout
  // 显示 LoginCard。用事件而非直接 import React，保持 http.ts 纯净。
  // 例外：/api/login 的 401 是"密码错误"这类用户可见的业务错误，不是 session 过期，
  // 不能触发 refreshSession——sessionLoading 翻转会把登录表单卸载，错误信息被冲掉。
  // /api/oauth/2fa 同理：验证码错误返回 401，属于用户可见的业务错误。
  // 触发 refreshSession 会把 LoginCard 卸载重挂，错误提示和已输入的验证码一起消失。
  // review-2026-07-26 复审
  const businessAuthErrorPaths = ["/api/login", "/api/oauth/2fa"];
  if (
    response.status === 401 &&
    !businessAuthErrorPaths.some((path) => input.includes(path)) &&
    typeof window !== "undefined"
  ) {
    window.dispatchEvent(new CustomEvent("wait:unauthorized"));
  }
  return new ApiError(getErrorMessage(body, response.statusText || "Request failed"), response.status, body);
}

// requestRaw 返回原始 Response（已应用 withDefaults + 401 兜底）。
// 适用于需要读 response header 或返回 blob 的调用点，避免再写裸 fetch。
export async function requestRaw(input: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(input, withDefaults(init));
  if (!response.ok) {
    const body = await readBody(response).catch(() => null);
    throw await buildApiError(input, response, body);
  }
  return response;
}

// requestJsonWithHeaders 适用于既需要解析 body 又需要读 response header
// （如分页接口的 X-Page / X-Total-Count）的调用点。同样带 401 兜底。
export interface ResponseWithHeaders<T> {
  data: T;
  headers: Headers;
  status: number;
}

export async function requestJsonWithHeaders<T>(
  input: string,
  init: RequestInit = {},
  validator?: Validator<T>,
): Promise<ResponseWithHeaders<T>> {
  const response = await fetch(input, withDefaults(init));
  const body = await readBody(response);
  if (!response.ok) {
    throw await buildApiError(input, response, body);
  }
  return {
    data: validateWith(body, validator),
    headers: response.headers,
    status: response.status,
  };
}

export async function requestEnvelope<T>(input: string, init: RequestInit = {}, validator?: Validator<T>) {
  return requestJson<ApiEnvelope<T>>(input, init, (body) => {
    const record = expectRecord(body, "Expected API envelope object");
    const status = expectString(record.status, "Expected API envelope status");
    if (status !== "success") {
      throw new ApiResponseError(getErrorMessage(body, "API returned non-success status"), body);
    }
    if (record.message !== undefined && typeof record.message !== "string") {
      throw new ApiResponseError("Expected API envelope message to be a string", body);
    }

    return {
      status,
      message: record.message,
      data: validateWith(record.data, validator),
    };
  });
}

export function asJsonRequest(body?: unknown, init: Omit<RequestInit, "body"> = {}): RequestInit {
  return {
    ...init,
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export function withRequestDefaults(init: RequestInit = {}) {
  return withDefaults(init);
}
