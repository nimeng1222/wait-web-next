import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Incident, IncidentDetail } from "../types";
import { IncidentsPage } from "./IncidentsPage";

const mocks = vi.hoisted(() => ({
  fetchIncident: vi.fn(),
  fetchIncidents: vi.fn(),
  fetchIncidentSummary: vi.fn(),
  updateIncidentStatus: vi.fn(),
}));

vi.mock("../api", () => mocks);

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({
    lang: "en",
    t: (key: string, params?: Record<string, string>) => params?.count ? `${key}:${params.count}` : key,
  }),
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

function incident(id: number, title: string): Incident {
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
  };
}

function detail(value: Incident): IncidentDetail {
  return { incident: value, events: [] };
}

describe("IncidentsPage request ordering", () => {
  beforeEach(() => {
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
