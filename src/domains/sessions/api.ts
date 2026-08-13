import { asJsonRequest, requestEnvelope, requestJson } from "@/shared/utils/http";
import type { SessionsPayload } from "./types";

export async function fetchSessions(signal?: AbortSignal) {
  return requestJson<SessionsPayload>("/api/admin/session/get", { signal });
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
