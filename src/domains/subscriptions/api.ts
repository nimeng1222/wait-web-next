import { asJsonRequest, requestEnvelope } from "@/shared/utils/http";
import type { Subscription, SubscriptionStats } from "./types";

export async function fetchSubscriptions() {
  const response = await requestEnvelope<Subscription[]>("/api/admin/subscription/list");
  return response.data ?? [];
}

export async function fetchSubscriptionStats() {
  const response = await requestEnvelope<SubscriptionStats>("/api/admin/subscription/stats");
  return response.data;
}

export async function addSubscription(payload: Record<string, unknown>) {
  return requestEnvelope<Record<string, unknown>>(
    "/api/admin/subscription/add",
    asJsonRequest(payload, { method: "POST" }),
  );
}

export async function editSubscription(id: number, payload: Record<string, unknown>) {
  return requestEnvelope<Record<string, unknown>>(
    `/api/admin/subscription/${id}/edit`,
    asJsonRequest(payload, { method: "POST" }),
  );
}

export async function removeSubscription(id: number) {
  return requestEnvelope<Record<string, unknown>>(`/api/admin/subscription/${id}/remove`, {
    method: "POST",
  });
}
