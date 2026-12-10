// review-2026-12-10 W-H1: centralize release fallback version and strictly validate
// backend version & endpoint origin before interpolating into shell commands.
export const DEFAULT_RELEASE_VERSION = "v0.1.80";

const RELEASE_REPO = "nimeng1222/wait-release";
const STRICT_RELEASE_VERSION_RE = /^v\d+\.\d+\.\d+$/;
const SAFE_ENDPOINT_ORIGIN_RE = /^https?:\/\/[A-Za-z0-9.:\-[\]]+$/;
const SAFE_AGENT_TOKEN_RE = /^[A-Za-z0-9_-]+$/;

export function normalizeReleaseVersion(raw?: string | null): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || trimmed === "0.0.1" || trimmed === "v0.0.1") {
    return DEFAULT_RELEASE_VERSION;
  }
  const candidate = trimmed.startsWith("v") ? trimmed : `v${trimmed}`;
  return STRICT_RELEASE_VERSION_RE.test(candidate) ? candidate : DEFAULT_RELEASE_VERSION;
}

export function isValidEndpointOrigin(endpoint: string): boolean {
  return SAFE_ENDPOINT_ORIGIN_RE.test(endpoint);
}

export function buildInstallScript(
  token: string,
  version: string = DEFAULT_RELEASE_VERSION,
  endpoint: string = window.location.origin,
): string {
  // 安全校验（review-2026-07-21 F3 / review-2026-12-10 W-H1）：
  // 校验 token、version、endpoint 格式，并下载到 mktemp -d 私有临时目录执行，退出时自动清理。
  if (!SAFE_AGENT_TOKEN_RE.test(token)) {
    return "# Error: invalid token format. Please regenerate the agent token in admin panel.";
  }
  if (!isValidEndpointOrigin(endpoint)) {
    return "# Error: invalid panel endpoint origin. Please open the admin panel via a standard http(s) hostname.";
  }
  const safeVersion = normalizeReleaseVersion(version);
  const scriptUrl = `https://raw.githubusercontent.com/${RELEASE_REPO}/${safeVersion}/install-agent.sh`;
  return `(d=$(mktemp -d) && trap 'rm -rf "$d"' EXIT && curl -fsSL '${scriptUrl}' -o "$d/install-agent.sh" && chmod 700 "$d/install-agent.sh" && read -r -s WAIT_AGENT_TOKEN && printf '%s\\n' "$WAIT_AGENT_TOKEN" | sudo bash "$d/install-agent.sh" --endpoint '${endpoint}' --token-stdin; unset WAIT_AGENT_TOKEN)`;
}

export function buildUninstallScript(version: string = DEFAULT_RELEASE_VERSION): string {
  const safeVersion = normalizeReleaseVersion(version);
  const scriptUrl = `https://raw.githubusercontent.com/${RELEASE_REPO}/${safeVersion}/install-agent.sh`;
  return `(d=$(mktemp -d) && trap 'rm -rf "$d"' EXIT && curl -fsSL '${scriptUrl}' -o "$d/install-agent.sh" && chmod 700 "$d/install-agent.sh" && sudo bash "$d/install-agent.sh" --uninstall)`;
}
