const DEFAULT_TERMINAL_WS_PATH_TEMPLATE = "/api/admin/client/{uuid}/terminal";

function getTerminalWsEnv() {
  return import.meta.env as Record<string, string | undefined>;
}

export function buildTerminalWebSocketUrl(uuid: string) {
  const env = getTerminalWsEnv();
  const encodedUuid = encodeURIComponent(uuid);
  const template = (env.VITE_TERMINAL_WS_PATH_TEMPLATE || DEFAULT_TERMINAL_WS_PATH_TEMPLATE).trim();
  const path = template.includes("{uuid}")
    ? template.replaceAll("{uuid}", encodedUuid)
    : `${template.replace(/\/$/, "")}/${encodedUuid}`;

  const baseUrl = (env.VITE_TERMINAL_WS_BASE_URL || "").trim();
  if (baseUrl) {
    const resolved = new URL(baseUrl, window.location.origin);
    const protocol = resolved.protocol === "https:" ? "wss:" : resolved.protocol === "http:" ? "ws:" : resolved.protocol;
    return new URL(path, `${protocol}//${resolved.host}`).toString();
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return new URL(path, `${protocol}//${window.location.host}`).toString();
}
