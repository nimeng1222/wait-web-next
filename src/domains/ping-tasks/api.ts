import { asJsonRequest, requestEnvelope } from "@/shared/utils/http";
import type { PingTask, PingTaskForm } from "./types";

export async function fetchPingTasks(signal?: AbortSignal) {
  const response = await requestEnvelope<PingTask[]>("/api/admin/ping/", { signal });
  return response.data ?? [];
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
