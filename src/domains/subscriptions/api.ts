import {
  asJsonRequest,
  expectArray,
  expectBoolean,
  expectNumber,
  expectRecord,
  expectString,
  requestEnvelope,
} from "@/shared/utils/http";
import type { CurrencyStat, Subscription, SubscriptionStats } from "./types";

function stringOrEmpty(value: unknown, message: string) {
  return value === null || value === undefined ? "" : expectString(value, message);
}

function arrayOrEmpty(value: unknown, message: string) {
  return value === null || value === undefined ? [] : expectArray(value, message);
}

// Validate numeric values before callers use toFixed or date arithmetic.
// review-2026-08-16 P3-13
function parseSubscription(value: unknown): Subscription {
  const record = expectRecord(value, "Expected subscription record");
  return {
    id: expectNumber(record.id, "Expected subscription id"),
    subscription_name: expectString(record.subscription_name, "Expected subscription name"),
    plan_name: expectString(record.plan_name, "Expected subscription plan"),
    price: expectNumber(record.price, "Expected subscription price"),
    billing_cycle: expectNumber(record.billing_cycle, "Expected subscription billing cycle"),
    currency: stringOrEmpty(record.currency, "Expected subscription currency"),
    auto_renewal: expectBoolean(record.auto_renewal, "Expected subscription auto_renewal"),
    next_renewal_at: stringOrEmpty(record.next_renewal_at, "Expected subscription next_renewal_at"),
    created_at: stringOrEmpty(record.created_at, "Expected subscription created_at"),
    updated_at: stringOrEmpty(record.updated_at, "Expected subscription updated_at"),
  };
}

function parseCurrencyStat(value: unknown): CurrencyStat {
  const record = expectRecord(value, "Expected subscription currency stat");
  return {
    currency: expectString(record.currency, "Expected currency stat currency"),
    total_price: expectNumber(record.total_price, "Expected currency stat total_price"),
    monthly_cost: expectNumber(record.monthly_cost, "Expected currency stat monthly_cost"),
    yearly_cost: expectNumber(record.yearly_cost, "Expected currency stat yearly_cost"),
    count: expectNumber(record.count, "Expected currency stat count"),
  };
}

function parseSubscriptionList(value: unknown) {
  return arrayOrEmpty(value, "Expected subscription list").map(parseSubscription);
}

function parseSubscriptionStats(value: unknown): SubscriptionStats {
  const record = expectRecord(value, "Expected subscription stats");
  return {
    total_count: expectNumber(record.total_count, "Expected subscription total_count"),
    expiring_soon: arrayOrEmpty(record.expiring_soon, "Expected expiring subscription list").map(parseSubscription),
    expired: arrayOrEmpty(record.expired, "Expected expired subscription list").map(parseSubscription),
    expiring_count: expectNumber(record.expiring_count, "Expected subscription expiring_count"),
    expired_count: expectNumber(record.expired_count, "Expected subscription expired_count"),
    currency_stats: arrayOrEmpty(record.currency_stats, "Expected subscription currency stats").map(parseCurrencyStat),
  };
}

export async function fetchSubscriptions(signal?: AbortSignal) {
  const response = await requestEnvelope<Subscription[]>("/api/admin/subscription/list", { signal }, parseSubscriptionList);
  return response.data;
}

export async function fetchSubscriptionStats(signal?: AbortSignal) {
  const response = await requestEnvelope<SubscriptionStats>("/api/admin/subscription/stats", { signal }, parseSubscriptionStats);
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
