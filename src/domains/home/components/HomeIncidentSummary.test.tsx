import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emitIncidentChanged } from "@/shared/utils/dashboardEvents";

const mocks = vi.hoisted(() => ({
  fetchPublicIncidentSummary: vi.fn(),
  fetchIncidents: vi.fn(),
  session: { logged_in: true, username: "admin" },
}));

vi.mock("@/app/providers/AppStateProvider", () => ({
  useAppState: () => ({ session: mocks.session, sessionLoading: false }),
}));
vi.mock("../api", () => ({ fetchPublicIncidentSummary: mocks.fetchPublicIncidentSummary }));
vi.mock("@/domains/monitoring/api", () => ({ fetchIncidents: mocks.fetchIncidents }));

import { HomeIncidentSummary } from "./HomeIncidentSummary";

const incident = {
  id: 7,
  fingerprint: "probe:7",
  source_type: "synthetic",
  source_id: "7",
  rule_id: "availability",
  resource_type: "check",
  resource_id: "7",
  node_uuid: "",
  title: "API 探测失败",
  message: "请求超时",
  severity: "critical",
  status: "open",
  first_seen_at: "2026-08-13T00:00:00Z",
  last_seen_at: "2026-08-13T00:01:00Z",
  acknowledged_at: null,
  acknowledged_by: "",
  muted_at: null,
  muted_until: null,
  muted_by: "",
  mute_mode: "",
  resolved_at: null,
  occurrence_count: 1,
  notification_count: 1,
  last_notified_at: null,
  notification_sent: true,
  suppressed: false,
};

afterEach(() => {
  mocks.fetchPublicIncidentSummary.mockReset();
  mocks.fetchIncidents.mockReset();
  mocks.session = { logged_in: true, username: "admin" };
});

describe("HomeIncidentSummary", () => {
  it("opens protected incident details for a signed-in user", async () => {
    mocks.fetchPublicIncidentSummary.mockResolvedValue({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null });
    mocks.fetchIncidents.mockResolvedValue([incident]);
    render(<MemoryRouter><HomeIncidentSummary /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "查看服务健康详情" }));

    expect(await screen.findByRole("dialog", { name: "服务健康详情" })).toBeInTheDocument();
    expect(await screen.findByText("API 探测失败")).toBeInTheDocument();
    expect(screen.getByText("请求超时")).toBeInTheDocument();
    expect(mocks.fetchIncidents).toHaveBeenCalledWith("open", expect.any(AbortSignal));
  });

  it("keeps incident details redacted for a guest", async () => {
    mocks.session = { logged_in: false, username: "Guest" };
    mocks.fetchPublicIncidentSummary.mockResolvedValue({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null });
    render(<MemoryRouter><HomeIncidentSummary /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "查看服务健康详情" }));

    expect(await screen.findByText("登录后查看具体问题")).toBeInTheDocument();
    await waitFor(() => expect(mocks.fetchIncidents).not.toHaveBeenCalled());
  });

  it("keeps the last successful summary when a refresh fails", async () => {
    mocks.fetchPublicIncidentSummary
      .mockResolvedValueOnce({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null })
      .mockRejectedValueOnce(new Error("temporary outage"));
    render(<MemoryRouter><HomeIncidentSummary /></MemoryRouter>);

    expect(await screen.findByText("1 个进行中")).toBeInTheDocument();
    const signal = mocks.fetchPublicIncidentSummary.mock.calls[0]?.[0] as AbortSignal;
    expect(signal).toBeInstanceOf(AbortSignal);
    emitIncidentChanged();
    await waitFor(() => expect(mocks.fetchPublicIncidentSummary).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "查看服务健康详情" })).toBeInTheDocument();
  });

  it("shows the mapped node name linked to the instance page", async () => {
    mocks.fetchPublicIncidentSummary.mockResolvedValue({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null });
    mocks.fetchIncidents.mockResolvedValue([{ ...incident, node_uuid: "uuid-1" }]);
    render(<MemoryRouter><HomeIncidentSummary nodeNames={{ "uuid-1": "web-01" }} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "查看服务健康详情" }));

    const link = await screen.findByRole("link", { name: "web-01" });
    expect(link).toHaveAttribute("href", "/instance/uuid-1");
    expect(screen.getByText(/^节点/)).toBeInTheDocument();
  });

  it("falls back to the node uuid when the name mapping is missing", async () => {
    mocks.fetchPublicIncidentSummary.mockResolvedValue({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null });
    mocks.fetchIncidents.mockResolvedValue([{ ...incident, node_uuid: "uuid-42" }]);
    render(<MemoryRouter><HomeIncidentSummary nodeNames={{}} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "查看服务健康详情" }));

    const link = await screen.findByRole("link", { name: "uuid-42" });
    expect(link).toHaveAttribute("href", "/instance/uuid-42");
  });

  it("hides the node field when the incident has no node uuid", async () => {
    mocks.fetchPublicIncidentSummary.mockResolvedValue({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null });
    mocks.fetchIncidents.mockResolvedValue([incident]);
    render(<MemoryRouter><HomeIncidentSummary nodeNames={{ "": "ignored" }} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "查看服务健康详情" }));

    expect(await screen.findByText("API 探测失败")).toBeInTheDocument();
    expect(screen.queryByText(/^节点/)).not.toBeInTheDocument();
  });

  it("translates backend English incident text in the default language", async () => {
    mocks.fetchPublicIncidentSummary.mockResolvedValue({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null });
    mocks.fetchIncidents.mockResolvedValue([{
      ...incident,
      title: "Network quality degraded",
      message: "Ping failed or packet was lost",
    }]);
    render(<MemoryRouter><HomeIncidentSummary /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "查看服务健康详情" }));

    expect(await screen.findByText("网络质量下降")).toBeInTheDocument();
    expect(screen.getByText("Ping 失败或出现丢包")).toBeInTheDocument();
    expect(screen.queryByText("Network quality degraded")).not.toBeInTheDocument();
    expect(screen.queryByText("Ping failed or packet was lost")).not.toBeInTheDocument();
  });
});
