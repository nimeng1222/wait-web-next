import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationOfflinePage } from "./NotificationOfflinePage";

const mocks = vi.hoisted(() => ({
  editOfflineNotifications: vi.fn(),
  fetchOfflineNotifications: vi.fn(),
  nodes: [{ uuid: "node-1", name: "Node One", weight: 1 }],
}));

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({
    t: (key: string) => ({
      "notificationOffline.saveGracePeriod": "Save",
      "notificationOffline.enabled": "Enabled",
      "notificationOffline.disabled": "Disabled",
      "notificationOffline.gracePeriodLabel": "Grace Period",
      "notificationOffline.selectedCount": "{count} selected",
      "notificationOffline.batchEnable": "Batch Enable",
      "notificationOffline.batchDisable": "Batch Disable",
      "notificationOffline.searchLabel": "Search",
    })[key] ?? key,
  }),
}));

vi.mock("@/domains/home/hooks/useHomeNodes", () => ({
  useNodeDirectory: () => ({
    nodes: mocks.nodes,
    loading: false,
  }),
}));

vi.mock("@/domains/settings/api", () => ({
  editOfflineNotifications: mocks.editOfflineNotifications,
  fetchOfflineNotifications: mocks.fetchOfflineNotifications,
}));

describe("NotificationOfflinePage grace period editing", () => {
  beforeEach(() => {
    mocks.nodes = [{ uuid: "node-1", name: "Node One", weight: 1 }];
    mocks.editOfflineNotifications.mockReset().mockResolvedValue(undefined);
    mocks.fetchOfflineNotifications.mockReset().mockResolvedValue([
      {
        client: "node-1",
        enable: true,
        grace_period: 180,
        last_notified: "",
      },
    ]);
  });

  it("keeps multi-digit edits local and writes once only after Save", async () => {
    render(<NotificationOfflinePage />);

    const inputs = await screen.findAllByRole("spinbutton", { name: "Grace Period: Node One" });
    const saveButtons = screen.getAllByRole("button", { name: "Save" });
    // review-2026-12-10: ResponsiveDataView mounts only the active viewport tree (desktop by default in jsdom).
    expect(inputs).toHaveLength(1);

    fireEvent.change(inputs[0], { target: { value: "3" } });
    expect(inputs[0]).toHaveValue(3);
    expect(mocks.editOfflineNotifications).not.toHaveBeenCalled();

    fireEvent.change(inputs[0], { target: { value: "30" } });
    expect(inputs[0]).toHaveValue(30);
    expect(mocks.editOfflineNotifications).not.toHaveBeenCalled();

    fireEvent.click(saveButtons[0]);

    await waitFor(() => {
      expect(mocks.editOfflineNotifications).toHaveBeenCalledTimes(1);
    });
    expect(mocks.editOfflineNotifications).toHaveBeenCalledWith([
      { client: "node-1", enable: true, grace_period: 30 },
    ]);
  });

  // review-2026-11-30 P2-22: batch actions preserve per-node grace_period and scope to filteredNodes.
  it("preserves per-node grace periods and scopes batch operations to filtered nodes", async () => {
    mocks.nodes = [
      { uuid: "node-1", name: "Alpha", weight: 1 },
      { uuid: "node-2", name: "Beta", weight: 2 },
    ];
    mocks.fetchOfflineNotifications.mockReset().mockResolvedValue([
      { client: "node-1", enable: false, grace_period: 120, last_notified: "" },
      { client: "node-2", enable: false, grace_period: 360, last_notified: "" },
    ]);

    render(<NotificationOfflinePage />);
    await screen.findAllByRole("spinbutton", { name: "Grace Period: Alpha" });

    // Single-tree desktop table mounts 1 select-all checkbox + 2 node checkboxes (index 0 is select-all)
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(3);
    const selectAll = checkboxes[0];
    fireEvent.click(selectAll);
    expect(screen.getByText("2 selected")).toBeVisible();

    // Batch enable preserves each node's own grace_period (120 vs 360)
    fireEvent.click(screen.getByRole("button", { name: "Batch Enable" }));
    await waitFor(() => {
      expect(mocks.editOfflineNotifications).toHaveBeenCalledWith([
        { client: "node-1", enable: true, grace_period: 120 },
        { client: "node-2", enable: true, grace_period: 360 },
      ]);
    });

    // Filtering down to "Beta" scopes count and batch disable to node-2 only
    mocks.editOfflineNotifications.mockClear();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Beta" } });
    expect(screen.getByText("1 selected")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Batch Disable" }));
    await waitFor(() => {
      expect(mocks.editOfflineNotifications).toHaveBeenCalledWith([
        { client: "node-2", enable: false, grace_period: 360 },
      ]);
    });
  });
});
