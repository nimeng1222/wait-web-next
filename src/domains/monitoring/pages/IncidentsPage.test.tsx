import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import zhMessages from "@/shared/i18n/messages.zh";
import type { Incident, IncidentDetail } from "../types";
import { IncidentsPage } from "./IncidentsPage";

const mocks = vi.hoisted(() => {
  // 默认 t 把 key 原样返回（既有用例的断言依赖这个行为）；zh 用例把 langState.t 换成 zhT。
  const keyT = (key: string, params?: Record<string, string>) => (params?.count ? `${key}:${params.count}` : key);
  return {
    fetchIncident: vi.fn(),
    fetchIncidents: vi.fn(),
    fetchIncidentSummary: vi.fn(),
    updateIncidentStatus: vi.fn(),
    fetchAdminClients: vi.fn(),
    keyT,
    langState: { lang: "en", t: keyT },
  };
});

vi.mock("../api", () => mocks);

vi.mock("@/domains/admin-clients/api", () => ({ fetchAdminClients: mocks.fetchAdminClients }));

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => mocks.langState,
}));

vi.mock("@/shared/utils/dashboardEvents", () => ({
  subscribeIncidentChanged: () => () => undefined,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function incident(id: number, title: string, overrides: Partial<Incident> = {}): Incident {
  return {
    id,
    fingerprint: `incident:${id}`,
    source_type: "synthetic",
    source_id: String(id),
    rule_id: String(id),
    resource_type: "check",
    resource_id: String(id),
    node_uuid: "",
    title,
    message: `${title} message`,
    severity: "critical",
    status: "open",
    first_seen_at: "2026-08-17T00:00:00Z",
    last_seen_at: "2026-08-17T00:01:00Z",
    acknowledged_at: null,
    acknowledged_by: "",
    muted_at: null,
    muted_until: null,
    muted_by: "",
    mute_mode: "",
    resolved_at: null,
    occurrence_count: 1,
    notification_count: 0,
    last_notified_at: null,
    notification_sent: false,
    suppressed: false,
    ...overrides,
  };
}

function detail(value: Incident): IncidentDetail {
  return { incident: value, events: [] };
}

// 与 LangProvider.resolveMessage 相同的 {param} 插值，查真实 zh 文案，验证英文硬编码文案被翻译。
function zhT(key: string, params?: Record<string, string>): string {
  const value = zhMessages[key] ?? key;
  return params ? value.replace(/\{(\w+)\}/g, (_, name: string) => params[name] || `{${name}}`) : value;
}

function adminClient(uuid: string, name: string) {
  return { uuid, name };
}

describe("IncidentsPage request ordering", () => {
  beforeEach(() => {
    mocks.langState.lang = "en";
    mocks.langState.t = mocks.keyT;
    mocks.fetchIncident.mockReset();
    mocks.fetchIncidents.mockReset();
    mocks.fetchIncidentSummary.mockReset().mockResolvedValue({
      open: 2,
      critical: 2,
      warning: 0,
      info: 0,
      last_resolved_at: null,
    });
    mocks.updateIncidentStatus.mockReset().mockResolvedValue(undefined);
    mocks.fetchAdminClients.mockReset().mockResolvedValue({ items: [] });
  });

  it("keeps the newest filter when an older refresh finishes last", async () => {
    const resolvedRequest = deferred<Incident[]>();
    const allRequest = deferred<Incident[]>();
    let resolvedSignal: AbortSignal | undefined;

    mocks.fetchIncidents.mockImplementation((status: string, signal?: AbortSignal) => {
      if (status === "open") return Promise.resolve([incident(1, "Open incident")]);
      if (status === "resolved") {
        resolvedSignal = signal;
        return resolvedRequest.promise;
      }
      return allRequest.promise;
    });

    render(<IncidentsPage />);
    await screen.findByText("Open incident");

    fireEvent.click(screen.getByRole("button", { name: "incidents.filter.resolved" }));
    await waitFor(() => expect(mocks.fetchIncidents).toHaveBeenCalledWith("resolved", expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole("button", { name: "incidents.filter.all" }));
    await waitFor(() => expect(mocks.fetchIncidents).toHaveBeenCalledWith("all", expect.any(AbortSignal)));
    expect(resolvedSignal?.aborted).toBe(true);

    await act(async () => {
      allRequest.resolve([incident(3, "All incident")]);
      await allRequest.promise;
    });
    expect(await screen.findByText("All incident")).toBeInTheDocument();

    await act(async () => {
      resolvedRequest.resolve([incident(2, "Stale resolved incident")]);
      await resolvedRequest.promise;
    });
    expect(screen.queryByText("Stale resolved incident")).not.toBeInTheDocument();
    expect(screen.getByText("All incident")).toBeInTheDocument();
  });

  it("keeps the most recently requested detail", async () => {
    const firstDetail = deferred<IncidentDetail>();
    const secondDetail = deferred<IncidentDetail>();
    let firstSignal: AbortSignal | undefined;
    const first = incident(1, "Incident A");
    const second = incident(2, "Incident B");

    mocks.fetchIncidents.mockResolvedValue([first, second]);
    mocks.fetchIncident.mockImplementation((id: number, signal?: AbortSignal) => {
      if (id === first.id) {
        firstSignal = signal;
        return firstDetail.promise;
      }
      return secondDetail.promise;
    });

    render(<IncidentsPage />);
    await screen.findByText("Incident A");

    fireEvent.click(screen.getByRole("button", { name: /Incident A/ }));
    await waitFor(() => expect(mocks.fetchIncident).toHaveBeenCalledWith(first.id, expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole("button", { name: /Incident B/ }));
    await waitFor(() => expect(mocks.fetchIncident).toHaveBeenCalledWith(second.id, expect.any(AbortSignal)));
    expect(firstSignal?.aborted).toBe(true);

    await act(async () => {
      secondDetail.resolve(detail({ ...second, title: "Detail B" }));
      await secondDetail.promise;
    });
    expect(await screen.findByRole("heading", { name: "Detail B" })).toBeInTheDocument();

    await act(async () => {
      firstDetail.resolve(detail({ ...first, title: "Stale Detail A" }));
      await firstDetail.promise;
    });
    expect(screen.queryByRole("heading", { name: "Stale Detail A" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Detail B" })).toBeInTheDocument();
  });
});

// R4 回归：升级链写入的 escalated 事件必须能解析，并在时间线里以本地化标签展示。
describe("IncidentsPage escalated timeline", () => {
  beforeEach(() => {
    mocks.langState.lang = "en";
    mocks.langState.t = mocks.keyT;
    mocks.fetchIncidents.mockReset().mockImplementation((status: string) =>
      Promise.resolve(status === "open" ? [incident(3, "probe down")] : []),
    );
    mocks.fetchIncidentSummary.mockReset().mockResolvedValue({
      open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null,
    });
    mocks.updateIncidentStatus.mockReset().mockResolvedValue(undefined);
    mocks.fetchIncident.mockReset();
    mocks.fetchAdminClients.mockReset().mockResolvedValue({ items: [] });
  });

  it("renders the escalated event with its localized label", async () => {
    const detail: IncidentDetail = {
      incident: incident(3, "probe down"),
      events: [
        {
          id: 1,
          incident_id: 3,
          type: "opened",
          actor_uuid: "",
          message: "probe down",
          created_at: "2026-08-17T00:00:00Z",
        },
        {
          id: 2,
          incident_id: 3,
          type: "notification_sent",
          actor_uuid: "",
          message: "alert delivered",
          created_at: "2026-08-17T00:00:30Z",
        },
        {
          id: 3,
          incident_id: 3,
          // 后端 database/monitoring/escalation.go 的 IncidentEscalatedEventType。
          type: "escalated",
          actor_uuid: "",
          message: "probe down is still unresolved",
          created_at: "2026-08-17T00:15:00Z",
        },
      ],
    };
    mocks.fetchIncident.mockResolvedValue(detail);

    render(<IncidentsPage />);
    fireEvent.click(await screen.findByText("probe down"));

    expect(await screen.findByText("incidents.event.escalated")).toBeTruthy();
    expect(screen.getByText("probe down is still unresolved")).toBeTruthy();
  });
});

// 节点归属展示 + 后端英文硬编码文案的 i18n 翻译。
describe("IncidentsPage node attribution and text translation", () => {
  beforeEach(() => {
    mocks.langState.lang = "en";
    mocks.langState.t = mocks.keyT;
    mocks.fetchIncidents.mockReset().mockResolvedValue([incident(1, "Open incident")]);
    mocks.fetchIncidentSummary.mockReset().mockResolvedValue({
      open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null,
    });
    mocks.updateIncidentStatus.mockReset().mockResolvedValue(undefined);
    mocks.fetchIncident.mockReset();
    mocks.fetchAdminClients.mockReset().mockResolvedValue({
      items: [adminClient("node-1", "HK-01"), adminClient("node-2", "Tokyo-02")],
    });
  });

  it("shows the node name when node_uuid maps to a client and fetches the directory once", async () => {
    mocks.fetchIncidents.mockResolvedValue([incident(1, "Open incident", { node_uuid: "node-1" })]);
    render(<IncidentsPage />);
    await screen.findByText("Open incident");
    expect(mocks.fetchAdminClients).toHaveBeenCalledWith({ limit: 500 }, expect.any(AbortSignal));
    expect(mocks.fetchAdminClients).toHaveBeenCalledTimes(1);
    expect(screen.getByText("incidents.node: HK-01")).toBeInTheDocument();
  });

  it("falls back to the node uuid when the node name is unknown", async () => {
    mocks.fetchIncidents.mockResolvedValue([incident(1, "Open incident", { node_uuid: "node-unknown" })]);
    render(<IncidentsPage />);
    await screen.findByText("Open incident");
    expect(screen.getByText("incidents.node: node-unknown")).toBeInTheDocument();
  });

  it("hides the node label when node_uuid is empty", async () => {
    render(<IncidentsPage />);
    await screen.findByText("Open incident");
    expect(screen.queryByText(/^incidents\.node:/)).not.toBeInTheDocument();
  });

  it("renders hardcoded English list text in Chinese under the zh locale", async () => {
    mocks.langState.lang = "zh";
    mocks.langState.t = zhT;
    mocks.fetchIncidents.mockResolvedValue([
      incident(1, "Network quality degraded", { message: "Ping failed or packet was lost" }),
    ]);
    render(<IncidentsPage />);
    expect(await screen.findByText("网络质量下降")).toBeInTheDocument();
    expect(screen.getByText("Ping 失败或出现丢包")).toBeInTheDocument();
  });

  it("translates detail panel title, message and event messages and shows the node", async () => {
    mocks.langState.lang = "zh";
    mocks.langState.t = zhT;
    mocks.fetchIncident.mockResolvedValue({
      incident: incident(1, "Network quality degraded", {
        node_uuid: "node-1",
        message: "Ping failed or packet was lost",
      }),
      events: [
        {
          id: 1,
          incident_id: 1,
          type: "opened",
          actor_uuid: "",
          message: "Probe recovered",
          created_at: "2026-08-17T00:00:00Z",
        },
      ],
    });
    render(<IncidentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Open incident/ }));
    expect(await screen.findByText("网络质量下降")).toBeInTheDocument();
    expect(screen.getByText("Ping 失败或出现丢包")).toBeInTheDocument();
    expect(screen.getByText("探测已恢复")).toBeInTheDocument();
    expect(screen.getByText("节点: HK-01")).toBeInTheDocument();
  });

  it("translates the incident title inside the mute confirmation dialog", async () => {
    mocks.fetchIncidents.mockResolvedValue([
      incident(1, "Network quality degraded", { message: "Ping failed or packet was lost" }),
    ]);
    render(<IncidentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "incidents.mute" }));
    const dialog = screen.getByRole("dialog", { name: "incidents.mute" });
    expect(within(dialog).getByText("incidents.text.networkDegraded")).toBeInTheDocument();
  });

  it("still shows the incident list when the node lookup fails", async () => {
    mocks.fetchAdminClients.mockReset().mockRejectedValue(new Error("node lookup failed"));
    mocks.fetchIncidents.mockResolvedValue([incident(1, "Open incident")]);
    render(<IncidentsPage />);
    expect(await screen.findByText("Open incident")).toBeInTheDocument();
    expect(screen.getByText("Open incident message")).toBeInTheDocument();
    expect(screen.queryByText("node lookup failed")).not.toBeInTheDocument();
    expect(screen.queryByText(/^incidents\.node:/)).not.toBeInTheDocument();
  });
});
