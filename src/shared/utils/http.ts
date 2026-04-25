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
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function isUnsafeMethod(method: string | undefined) {
  const normalized = (method ?? "GET").toUpperCase();
  return !["GET", "HEAD", "OPTIONS", "TRACE"].includes(normalized);
}

function withDefaults(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);

  if (init.body !== undefined && !headers.has("Content-Type")) {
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
    return value as T;
  }
  return validator(value);
}

export async function requestJson<T>(input: string, init: RequestInit = {}, validator?: Validator<T>): Promise<T> {
  const response = await fetch(input, withDefaults(init));
  const body = await readBody(response);

  if (!response.ok) {
    throw new ApiError(getErrorMessage(body, response.statusText || "Request failed"), response.status, body);
  }

  return validateWith(body, validator);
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
