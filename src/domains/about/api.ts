import { expectRecord, expectString, requestEnvelope } from "@/shared/utils/http";

export type VersionPayload = {
  version: string;
  hash: string;
};

function parseVersionPayload(value: unknown): VersionPayload {
  const record = expectRecord(value, "Expected version payload object");
  return {
    version: expectString(record.version, "Expected version string"),
    hash: expectString(record.hash, "Expected version hash"),
  };
}

export async function fetchVersion(signal?: AbortSignal) {
  const response = await requestEnvelope<VersionPayload>("/api/version", { signal }, parseVersionPayload);
  return response.data;
}
