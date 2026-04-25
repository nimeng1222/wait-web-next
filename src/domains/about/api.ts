import { requestEnvelope } from "@/shared/utils/http";

export type VersionPayload = {
  version: string;
  hash: string;
};

export async function fetchVersion() {
  const response = await requestEnvelope<VersionPayload>("/api/version");
  return response.data;
}
