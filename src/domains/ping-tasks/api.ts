import {
  asJsonRequest,
  expectArray,
  expectNumber,
  expectRecord,
  expectString,
  requestEnvelope,
} from "@/shared/utils/http";
import type { PingTask, PingTaskForm } from "./types";

// Reject malformed task collections at the HTTP boundary.
// review-2026-08-16 P3-13
function parsePingTask(value: unknown): PingTask {
  const record = expectRecord(value, "Expected ping task");
  const clients = record.clients === null || record.clients === undefined
    ? []
    : expectArray(record.clients, "Expected ping task clients").map((client) => expectString(client, "Expected ping task client uuid"));
  return {
    id: expectNumber(record.id, "Expected ping task id"),
    name: expectString(record.name, "Expected ping task name"),
    type: expectString(record.type, "Expected ping task type"),
    target: expectString(record.target, "Expected ping task target"),
    clients,
    interval: expectNumber(record.interval, "Expected ping task interval"),
    weight: record.weight === undefined ? 0 : expectNumber(record.weight, "Expected ping task weight"),
  };
}

function parsePingTaskList(value: unknown) {
  const rows = value === null ? [] : expectArray(value, "Expected ping task list");
  return rows.map(parsePingTask);
}

export async function fetchPingTasks(signal?: AbortSignal) {
  const response = await requestEnvelope<PingTask[]>("/api/admin/ping/", { signal }, parsePingTaskList);
  return response.data;
}

export async function addPingTask(input: PingTaskForm) {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/ping/add",
    asJsonRequest(input, { method: "POST" }),
  );
}

export async function updatePingTask(task: PingTask) {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/ping/edit",
    asJsonRequest({ tasks: [task] }, { method: "POST" }),
  );
}

export async function deletePingTask(id: number) {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/ping/delete",
    asJsonRequest({ id: [id] }, { method: "POST" }),
  );
}
