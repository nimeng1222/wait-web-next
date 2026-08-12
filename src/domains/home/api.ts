import { expectNumber, expectRecord, expectString, requestEnvelope } from "@/shared/utils/http";

export interface PublicIncidentSummary {
  open: number;
  critical: number;
  warning: number;
  info: number;
  last_resolved_at: string | null;
}

function parsePublicIncidentSummary(value: unknown): PublicIncidentSummary {
  const row = expectRecord(value);
  const resolved = row.last_resolved_at;
  return {
    open: expectNumber(row.open),
    critical: expectNumber(row.critical),
    warning: expectNumber(row.warning),
    info: expectNumber(row.info),
    last_resolved_at: resolved === null || resolved === undefined ? null : expectString(resolved),
  };
}

export async function fetchPublicIncidentSummary() {
  const response = await requestEnvelope("/api/public/incidents/summary", {}, parsePublicIncidentSummary);
  return response.data;
}
