import {
  asJsonRequest,
  expectArray,
  expectRecord,
  expectString,
  requestEnvelope,
  requestJson,
} from "@/shared/utils/http";
import type { SessionRecord, SessionsPayload } from "./types";

function stringOrEmpty(value: unknown, message: string) {
  return value === null || value === undefined ? "" : expectString(value, message);
}

// Keep untrusted response values out of session list rendering.
// review-2026-08-16 P3-13
function parseSession(value: unknown): SessionRecord {
  const record = expectRecord(value, "Expected session record");
  return {
    uuid: expectString(record.uuid, "Expected session uuid"),
    session: expectString(record.session, "Expected session management id"),
    user_agent: stringOrEmpty(record.user_agent, "Expected session user_agent"),
    ip: stringOrEmpty(record.ip, "Expected session ip"),
    login_method: stringOrEmpty(record.login_method, "Expected session login_method"),
    latest_online: stringOrEmpty(record.latest_online, "Expected session latest_online"),
    latest_ip: stringOrEmpty(record.latest_ip, "Expected session latest_ip"),
    latest_user_agent: stringOrEmpty(record.latest_user_agent, "Expected session latest_user_agent"),
    expires: stringOrEmpty(record.expires, "Expected session expires"),
    created_at: stringOrEmpty(record.created_at, "Expected session created_at"),
  };
}

function parseSessionsPayload(value: unknown): SessionsPayload {
  const payload = expectRecord(value, "Expected sessions payload");
  const status = expectString(payload.status, "Expected sessions status");
  if (status !== "success") {
    throw new Error("Sessions API returned a non-success status");
  }
  const rows = payload.data === null ? [] : expectArray(payload.data, "Expected sessions data");
  return {
    status,
    current: expectString(payload.current, "Expected current session id"),
    data: rows.map(parseSession),
  };
}

export async function fetchSessions(signal?: AbortSignal) {
  return requestJson<SessionsPayload>("/api/admin/session/get", { signal }, parseSessionsPayload);
}

export async function removeSession(session: string) {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/session/remove",
    asJsonRequest({ session }, { method: "POST" }),
  );
}

export async function removeAllSessions() {
  await requestEnvelope<Record<string, unknown>>("/api/admin/session/remove/all", {
    method: "POST",
  });
}
