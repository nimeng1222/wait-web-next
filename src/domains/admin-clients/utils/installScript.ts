// review-2026-12-10 W-H1: centralize release fallback version and strictly validate
// backend version & endpoint origin before interpolating into shell commands.
export const DEFAULT_RELEASE_VERSION = "v0.1.85";

const RELEASE_REPO = "nimeng1222/wait-release";
const STRICT_RELEASE_VERSION_RE = /^v\d+\.\d+\.\d+$/;
const SAFE_ENDPOINT_ORIGIN_RE = /^https?:\/\/[A-Za-z0-9.:\-[\]]+$/;
const SAFE_AGENT_TOKEN_RE = /^[A-Za-z0-9_-]+$/;

// Root/sudo compatibility: root (or root without sudo) runs directly; a
// non-root shell uses sudo only when it exists; otherwise fail with a hint.
const ROOT_OR_SUDO_GUARD =
  `if [ "$(id -u)" -ne 0 ] && ! command -v sudo >/dev/null 2>&1; then ` +
  `printf '错误：当前用户不是 root 且未找到 sudo，请切换到 root（例如 su -）后重试\\n' >&2; exit 1; fi && ` +
  `as_root() { if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi; }`;

// 一次性 Token 提示：明确告知粘贴内容不显示、回车继续，空输入直接报错。
const AGENT_TOKEN_PROMPT =
  `printf '请粘贴一次性 Agent Token（输入时不显示），粘贴后按回车继续: ' >&2 && ` +
  `IFS= read -r -s WAIT_AGENT_TOKEN && printf '\\n' >&2 && ` +
  `if [ -z "$WAIT_AGENT_TOKEN" ]; then printf '错误：未输入 Token，已取消\\n' >&2; exit 1; fi`;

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
  return `(d=$(mktemp -d) && trap 'rm -rf "$d"' EXIT && curl -fsSL '${scriptUrl}' -o "$d/install-agent.sh" && chmod 700 "$d/install-agent.sh" && ${ROOT_OR_SUDO_GUARD} && ${AGENT_TOKEN_PROMPT} && printf '%s\\n' "$WAIT_AGENT_TOKEN" | as_root bash "$d/install-agent.sh" --endpoint '${endpoint}' --token-stdin; _rc=$?; unset WAIT_AGENT_TOKEN; exit "$_rc")`;
}

export function buildUninstallScript(version: string = DEFAULT_RELEASE_VERSION): string {
  const safeVersion = normalizeReleaseVersion(version);
  const scriptUrl = `https://raw.githubusercontent.com/${RELEASE_REPO}/${safeVersion}/install-agent.sh`;
  return `(d=$(mktemp -d) && trap 'rm -rf "$d"' EXIT && curl -fsSL '${scriptUrl}' -o "$d/install-agent.sh" && chmod 700 "$d/install-agent.sh" && ${ROOT_OR_SUDO_GUARD} && as_root bash "$d/install-agent.sh" --uninstall)`;
}
