import {
  expectArray,
  expectNumber,
  expectRecord,
  expectString,
  requestEnvelope,
} from "@/shared/utils/http";
import type { PingRecord, PingResponse, PingTaskSummary } from "./latencyChart";

const CACHE_TTL_MS = 45_000;
const MAX_BATCH_SIZE = 50;
const MAX_CACHE_ENTRIES = 500;

type CacheEntry = {
  expiresAt: number;
  response: PingResponse;
};

type QueueWaiter = {
  reject: (cause: unknown) => void;
  resolve: (response: PingResponse) => void;
};

const cache = new Map<string, CacheEntry>();
const queue = new Map<string, QueueWaiter[]>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;

function optionalFiniteNumber(value: unknown): number | undefined {
  return value === undefined || value === null ? undefined : expectNumber(value);
}

function validatePingRecord(value: unknown): PingRecord {
  const record = expectRecord(value, "Expected ping record object");
  return {
    task_id: expectNumber(record.task_id, "Expected ping task id"),
    time: expectString(record.time, "Expected ping record time"),
    value: expectNumber(record.value, "Expected ping record value"),
  };
}

function validatePingTask(value: unknown): PingTaskSummary {
  const task = expectRecord(value, "Expected ping task object");
  return {
    id: expectNumber(task.id, "Expected ping task id"),
    name: expectString(task.name, "Expected ping task name"),
    interval: expectNumber(task.interval, "Expected ping task interval"),
    loss: expectNumber(task.loss, "Expected ping task loss"),
    avg: optionalFiniteNumber(task.avg),
    min: optionalFiniteNumber(task.min),
    max: optionalFiniteNumber(task.max),
  };
}

function validatePingResponse(value: unknown): PingResponse {
  const response = expectRecord(value, "Expected ping node response");
  return {
    records: expectArray(response.records, "Expected ping records array").map(validatePingRecord),
    tasks: expectArray(response.tasks, "Expected ping tasks array").map(validatePingTask),
  };
}

export function validatePingBatchResponse(value: unknown): Record<string, PingResponse> {
  const response = expectRecord(value, "Expected ping batch response");
  const nodes = expectRecord(response.nodes, "Expected ping batch nodes");
  return Object.fromEntries(Object.entries(nodes).map(([uuid, node]) => [uuid, validatePingResponse(node)]));
}

function scheduleFlush() {
  if (flushTimer !== undefined) return;
  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    void flushQueue();
  }, 0);
}

async function flushQueue() {
  const batch = Array.from(queue.entries()).slice(0, MAX_BATCH_SIZE);
  if (batch.length === 0) return;
  for (const [uuid] of batch) queue.delete(uuid);

  const uuids = batch.map(([uuid]) => uuid);
  try {
    const payload = await requestEnvelope(
      `/api/records/ping/batch?uuids=${encodeURIComponent(uuids.join(","))}&hours=1`,
      {},
      validatePingBatchResponse,
    );
    const now = Date.now();
    for (const [key, entry] of cache) if (entry.expiresAt <= now) cache.delete(key);
    const expiresAt = now + CACHE_TTL_MS;
    for (const [uuid, waiters] of batch) {
      const response = payload.data[uuid] ?? { records: [], tasks: [] };
      cache.delete(uuid);
      cache.set(uuid, { expiresAt, response });
      while (cache.size > MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
      }
      for (const waiter of waiters) waiter.resolve(response);
    }
  } catch (cause) {
    for (const [, waiters] of batch) {
      for (const waiter of waiters) waiter.reject(cause);
    }
  } finally {
    if (queue.size > 0) scheduleFlush();
  }
}

function enqueueLatencyRequest(nodeUuid: string): Promise<PingResponse> {
  const cached = cache.get(nodeUuid);
  if (cached && cached.expiresAt > Date.now()) {
    cache.delete(nodeUuid); cache.set(nodeUuid, cached);
    return Promise.resolve(cached.response);
  }
  cache.delete(nodeUuid);

  return new Promise((resolve, reject) => {
    const waiters = queue.get(nodeUuid) ?? [];
    waiters.push({ resolve, reject });
    queue.set(nodeUuid, waiters);
    scheduleFlush();
  });
}

function abortError() {
  return new DOMException("The request was aborted", "AbortError");
}

export function loadNodeLatency(nodeUuid: string, signal?: AbortSignal): Promise<PingResponse> {
  if (signal?.aborted) return Promise.reject(abortError());
  const request = enqueueLatencyRequest(nodeUuid);
  if (!signal) return request;

  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    request.then(
      (response) => {
        signal.removeEventListener("abort", onAbort);
        if (!signal.aborted) resolve(response);
      },
      (cause) => {
        signal.removeEventListener("abort", onAbort);
        if (!signal.aborted) reject(cause);
      },
    );
  });
}

export function clearLatencyRequestCache() {
  cache.clear();
}
