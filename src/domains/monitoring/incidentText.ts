type TranslateFn = (key: string, params?: Record<string, string>) => string;

const EXACT_KEYS: Record<string, string> = {
  "Network quality degraded": "incidents.text.networkDegraded",
  "Ping failed or packet was lost": "incidents.text.pingFailed",
  "Probe recovered": "incidents.text.probeRecovered",
  "The probe succeeded and the incident recovered.": "incidents.text.probeRecoveredNotice",
  "Incident acknowledged": "incidents.text.acknowledged",
  "Notifications muted until recovery": "incidents.text.mutedUntilRecovery",
  "Notifications resumed": "incidents.text.resumed",
  "Recovery notification sent": "incidents.text.recoveryNotificationSent",
};

export function translateIncidentText(t: TranslateFn, text: string): string {
  const exact = EXACT_KEYS[text];
  if (exact !== undefined) return t(exact);

  const ping = /^Ping recovered at (\d+) ms$/.exec(text);
  if (ping) return t("incidents.text.pingRecovered", { ms: ping[1] });

  const mute = /^Notifications muted until (.+)$/.exec(text);
  if (mute) return t("incidents.text.mutedUntil", { until: mute[1] });

  const offlineMessage = /^🔴(.+) is offline$/.exec(text);
  if (offlineMessage) return t("incidents.text.nodeOfflineMessage", { name: offlineMessage[1] });

  const onlineMessage = /^🟢(.+) is online$/.exec(text);
  if (onlineMessage) return t("incidents.text.nodeOnlineMessage", { name: onlineMessage[1] });

  const certExpiring = /^(.+) certificate expiring$/.exec(text);
  if (certExpiring) return t("incidents.text.checkCertExpiring", { name: certExpiring[1] });

  const unavailable = /^(.+) unavailable$/.exec(text);
  if (unavailable) return t("incidents.text.checkUnavailable", { name: unavailable[1] });

  const offline = /^(.+) is offline$/.exec(text);
  if (offline) return t("incidents.text.nodeOffline", { name: offline[1] });

  const recovered = /^(.+) recovered$/.exec(text);
  if (recovered) return t("incidents.text.checkRecovered", { name: recovered[1] });

  const load = /^(.+) on (.+)$/.exec(text);
  if (load) return t("incidents.text.loadAlert", { task: load[1], node: load[2] });

  return text;
}
