import {
  asJsonRequest,
  expectBoolean,
  expectRecord,
  expectString,
  optionalString,
  requestEnvelope,
} from "@/shared/utils/http";

export type VersionPayload = {
  version: string;
  hash: string;
};

export type SystemUpdateStatus = {
  current_version: string;
  build_hash: string;
  systemd_managed: boolean;
  upgrade_supported: boolean;
  unsupported_reason?: string;
  upgrade_in_progress: boolean;
  upgrade_target_version?: string;
  upgrade_phase?: string;
};

export type SystemUpdateCheck = {
  current_version: string;
  latest_version: string;
  has_update: boolean;
  release_url?: string;
  published_at?: string;
};

export type SystemUpdateUpgradeResult = {
  from_version: string;
  to_version: string;
  restarting: boolean;
};

function parseVersionPayload(value: unknown): VersionPayload {
  const record = expectRecord(value, "Expected version payload object");
  return {
    version: expectString(record.version, "Expected version string"),
    hash: expectString(record.hash, "Expected version hash"),
  };
}

function parseSystemUpdateStatus(value: unknown): SystemUpdateStatus {
  const record = expectRecord(value, "Expected system update status object");
  return {
    current_version: expectString(record.current_version, "Expected system update current_version"),
    build_hash: expectString(record.build_hash, "Expected system update build_hash"),
    systemd_managed: expectBoolean(record.systemd_managed, "Expected system update systemd_managed"),
    upgrade_supported: expectBoolean(record.upgrade_supported, "Expected system update upgrade_supported"),
    unsupported_reason: optionalString(record.unsupported_reason),
    upgrade_in_progress: expectBoolean(record.upgrade_in_progress, "Expected system update upgrade_in_progress"),
    upgrade_target_version: optionalString(record.upgrade_target_version),
    upgrade_phase: optionalString(record.upgrade_phase),
  };
}

function parseSystemUpdateCheck(value: unknown): SystemUpdateCheck {
  const record = expectRecord(value, "Expected system update check object");
  return {
    current_version: expectString(record.current_version, "Expected system update check current_version"),
    latest_version: expectString(record.latest_version, "Expected system update check latest_version"),
    has_update: expectBoolean(record.has_update, "Expected system update check has_update"),
    release_url: optionalString(record.release_url),
    published_at: optionalString(record.published_at),
  };
}

function parseSystemUpdateUpgradeResult(value: unknown): SystemUpdateUpgradeResult {
  const record = expectRecord(value, "Expected system update upgrade result object");
  return {
    from_version: expectString(record.from_version, "Expected system update result from_version"),
    to_version: expectString(record.to_version, "Expected system update result to_version"),
    restarting: expectBoolean(record.restarting, "Expected system update result restarting"),
  };
}

export async function fetchVersion(signal?: AbortSignal) {
  const response = await requestEnvelope<VersionPayload>("/api/version", { signal }, parseVersionPayload);
  return response.data;
}

export async function fetchSystemUpdateStatus(signal?: AbortSignal) {
  const response = await requestEnvelope<SystemUpdateStatus>(
    "/api/admin/update/system",
    { signal },
    parseSystemUpdateStatus,
  );
  return response.data;
}

export async function checkSystemUpdate(signal?: AbortSignal) {
  const response = await requestEnvelope<SystemUpdateCheck>(
    "/api/admin/update/system/check",
    { signal },
    parseSystemUpdateCheck,
  );
  return response.data;
}

export async function startSystemUpdateUpgrade(version: string) {
  const response = await requestEnvelope<SystemUpdateUpgradeResult>(
    "/api/admin/update/system/upgrade",
    asJsonRequest({ version }, { method: "POST" }),
    parseSystemUpdateUpgradeResult,
  );
  return response.data;
}
