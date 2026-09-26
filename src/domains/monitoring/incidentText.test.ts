import { describe, expect, it } from "vitest";

import messagesEn from "@/shared/i18n/messages.en";
import messagesZh from "@/shared/i18n/messages.zh";

import { translateIncidentText } from "./incidentText";

interface RecordedCall {
  key: string;
  params?: Record<string, string>;
}

function recordingT() {
  const calls: RecordedCall[] = [];
  const t = (key: string, params?: Record<string, string>): string => {
    calls.push({ key, params });
    return params
      ? `${key}(${Object.entries(params).map(([k, v]) => `${k}=${v}`).join(";")})`
      : key;
  };
  return { t, calls };
}

describe("translateIncidentText exact matches", () => {
  const cases: Array<[string, string]> = [
    ["Network quality degraded", "incidents.text.networkDegraded"],
    ["Ping failed or packet was lost", "incidents.text.pingFailed"],
    ["Probe recovered", "incidents.text.probeRecovered"],
    ["The probe succeeded and the incident recovered.", "incidents.text.probeRecoveredNotice"],
    ["Incident acknowledged", "incidents.text.acknowledged"],
    ["Notifications muted until recovery", "incidents.text.mutedUntilRecovery"],
    ["Notifications resumed", "incidents.text.resumed"],
    ["Recovery notification sent", "incidents.text.recoveryNotificationSent"],
  ];

  it.each(cases)("maps %j to %s without params", (text, key) => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, text)).toBe(key);
    expect(calls).toEqual([{ key }]);
  });

  it("prefers the exact probe message over a generic recovered suffix", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "Probe recovered")).toBe("incidents.text.probeRecovered");
    expect(calls[0].key).toBe("incidents.text.probeRecovered");
  });

  it("prefers the exact mute message over the timed mute pattern", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "Notifications muted until recovery")).toBe("incidents.text.mutedUntilRecovery");
    expect(calls[0].params).toBeUndefined();
  });
});

describe("translateIncidentText pattern matches", () => {
  it("extracts the latency from a ping recovery message", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "Ping recovered at 42 ms")).toBe("incidents.text.pingRecovered(ms=42)");
    expect(calls).toEqual([{ key: "incidents.text.pingRecovered", params: { ms: "42" } }]);
  });

  it("passes the mute deadline through verbatim without parsing it", () => {
    const { t, calls } = recordingT();
    const text = "Notifications muted until 2026-09-26T16:35:48+08:00";
    expect(translateIncidentText(t, text)).toBe("incidents.text.mutedUntil(until=2026-09-26T16:35:48+08:00)");
    expect(calls).toEqual([{ key: "incidents.text.mutedUntil", params: { until: "2026-09-26T16:35:48+08:00" } }]);
  });

  it("extracts the node name from offline and online notification messages with emoji prefixes", () => {
    const offline = recordingT();
    expect(translateIncidentText(offline.t, "🔴db-01 is offline")).toBe("incidents.text.nodeOfflineMessage(name=db-01)");
    expect(offline.calls).toEqual([{ key: "incidents.text.nodeOfflineMessage", params: { name: "db-01" } }]);

    const online = recordingT();
    expect(translateIncidentText(online.t, "🟢db-01 is online")).toBe("incidents.text.nodeOnlineMessage(name=db-01)");
    expect(online.calls).toEqual([{ key: "incidents.text.nodeOnlineMessage", params: { name: "db-01" } }]);
  });

  it("keeps multi-word names whole in suffix matches", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "API gateway unavailable")).toBe("incidents.text.checkUnavailable(name=API gateway)");
    expect(calls).toEqual([{ key: "incidents.text.checkUnavailable", params: { name: "API gateway" } }]);
  });

  it("matches the certificate expiring suffix", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "API gateway certificate expiring")).toBe("incidents.text.checkCertExpiring(name=API gateway)");
    expect(calls).toEqual([{ key: "incidents.text.checkCertExpiring", params: { name: "API gateway" } }]);
  });

  it("matches the check recovered suffix", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "API gateway recovered")).toBe("incidents.text.checkRecovered(name=API gateway)");
    expect(calls).toEqual([{ key: "incidents.text.checkRecovered", params: { name: "API gateway" } }]);
  });

  it("matches the offline title suffix without an emoji", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "db-01 is offline")).toBe("incidents.text.nodeOffline(name=db-01)");
    expect(calls).toEqual([{ key: "incidents.text.nodeOffline", params: { name: "db-01" } }]);
  });

  it("splits a load alert on the last on so both sides keep their spaces", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "CPU load on prod node 1")).toBe("incidents.text.loadAlert(task=CPU load;node=prod node 1)");
    expect(calls).toEqual([{ key: "incidents.text.loadAlert", params: { task: "CPU load", node: "prod node 1" } }]);
  });

  it("splits a load alert whose task name itself contains on", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "backup on db on node-2")).toBe("incidents.text.loadAlert(task=backup on db;node=node-2)");
    expect(calls).toEqual([{ key: "incidents.text.loadAlert", params: { task: "backup on db", node: "node-2" } }]);
  });

  it("applies suffix matches before the on split", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "High load on web-01 unavailable")).toBe("incidents.text.checkUnavailable(name=High load on web-01)");
    expect(calls).toEqual([{ key: "incidents.text.checkUnavailable", params: { name: "High load on web-01" } }]);
  });

  it("keeps a node name that contains on inside the offline title", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "edge on site is offline")).toBe("incidents.text.nodeOffline(name=edge on site)");
    expect(calls).toEqual([{ key: "incidents.text.nodeOffline", params: { name: "edge on site" } }]);
  });
});

describe("translateIncidentText fallback", () => {
  it("returns unmatched text unchanged without calling t", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "Something else entirely")).toBe("Something else entirely");
    expect(calls).toEqual([]);
  });

  it("returns an empty string unchanged without calling t", () => {
    const { t, calls } = recordingT();
    expect(translateIncidentText(t, "")).toBe("");
    expect(calls).toEqual([]);
  });
});

describe("incident text i18n keys", () => {
  const keys = [
    "incidents.node",
    "incidents.text.networkDegraded",
    "incidents.text.pingFailed",
    "incidents.text.pingRecovered",
    "incidents.text.probeRecovered",
    "incidents.text.probeRecoveredNotice",
    "incidents.text.checkUnavailable",
    "incidents.text.checkCertExpiring",
    "incidents.text.checkRecovered",
    "incidents.text.nodeOffline",
    "incidents.text.nodeOfflineMessage",
    "incidents.text.nodeOnlineMessage",
    "incidents.text.loadAlert",
    "incidents.text.acknowledged",
    "incidents.text.mutedUntilRecovery",
    "incidents.text.mutedUntil",
    "incidents.text.resumed",
    "incidents.text.recoveryNotificationSent",
  ];

  it("defines every incident text key in both languages", () => {
    for (const key of keys) {
      expect(messagesEn[key], `en: ${key}`).toBeTruthy();
      expect(messagesZh[key], `zh: ${key}`).toBeTruthy();
    }
  });

  it("keeps the same parameter placeholders in both languages", () => {
    const placeholders = (value: string) => value.match(/\{(\w+)\}/g)?.sort() ?? [];
    for (const key of keys) {
      expect(placeholders(messagesEn[key]), `placeholders: ${key}`).toEqual(placeholders(messagesZh[key]));
    }
  });
});
