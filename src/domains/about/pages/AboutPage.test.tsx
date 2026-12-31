import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AboutPage } from "./AboutPage";

type TestStatus = {
  current_version: string;
  build_hash: string;
  systemd_managed: boolean;
  upgrade_supported: boolean;
  unsupported_reason?: string;
  upgrade_in_progress: boolean;
  upgrade_target_version?: string;
  upgrade_phase?: string;
};

const mocks = vi.hoisted(() => ({
  fetchVersion: vi.fn(),
  fetchSystemUpdateStatus: vi.fn(),
  checkSystemUpdate: vi.fn(),
  startSystemUpdateUpgrade: vi.fn(),
}));

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({ t: (key: string) => key }),
}));

vi.mock("@/app/providers/AppStateProvider", () => ({
  useAppState: () => ({
    publicInfo: {
      sitename: "wait",
      description: "",
      theme: "default",
      private_site: false,
      oauth_enable: false,
      record_preserve_time: 1,
      ping_record_preserve_time: 1,
    },
  }),
}));

vi.mock("../api", () => ({
  fetchVersion: mocks.fetchVersion,
  fetchSystemUpdateStatus: mocks.fetchSystemUpdateStatus,
  checkSystemUpdate: mocks.checkSystemUpdate,
  startSystemUpdateUpgrade: mocks.startSystemUpdateUpgrade,
}));

const idleStatus: TestStatus = {
  current_version: "0.1.85",
  build_hash: "abc",
  systemd_managed: true,
  upgrade_supported: true,
  upgrade_in_progress: false,
};

describe("AboutPage online upgrade", () => {
  beforeEach(() => {
    mocks.fetchVersion.mockReset().mockResolvedValue({ version: "0.1.85", hash: "abc" });
    mocks.fetchSystemUpdateStatus.mockReset().mockResolvedValue(idleStatus);
    mocks.checkSystemUpdate.mockReset().mockResolvedValue({
      current_version: "0.1.85",
      latest_version: "v0.1.86",
      has_update: true,
    });
    mocks.startSystemUpdateUpgrade.mockReset().mockResolvedValue({
      from_version: "0.1.85",
      to_version: "v0.1.86",
      restarting: true,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("checks for updates, requires confirmation, and refreshes after restart", async () => {
    let statusMode: "idle" | "waiting" | "upgraded" = "idle";
    let waitingCalls = 0;
    mocks.fetchSystemUpdateStatus.mockImplementation(async () => {
      if (statusMode === "waiting") {
        waitingCalls += 1;
        if (waitingCalls < 2) {
          return { ...idleStatus, upgrade_in_progress: true, upgrade_target_version: "v0.1.86" };
        }
        statusMode = "upgraded";
        return { ...idleStatus, current_version: "0.1.86" };
      }
      if (statusMode === "upgraded") {
        return { ...idleStatus, current_version: "0.1.86" };
      }
      return idleStatus;
    });
    mocks.startSystemUpdateUpgrade.mockImplementation(async () => {
      statusMode = "waiting";
      return { from_version: "0.1.85", to_version: "v0.1.86", restarting: true };
    });

    render(<AboutPage />);

    await screen.findAllByText("0.1.85");
    const upgradeButton = screen.getByRole("button", { name: "about.update.upgradeNow" }) as HTMLButtonElement;
    expect(upgradeButton).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "about.update.check" }));

    await waitFor(() => expect(screen.getByText("v0.1.86")).toBeVisible());
    expect(screen.getByText("about.update.newVersionAvailable")).toBeVisible();
    expect(upgradeButton).toBeEnabled();

    fireEvent.click(upgradeButton);
    expect(screen.getByText("about.update.confirmTitle")).toBeVisible();
    expect(mocks.startSystemUpdateUpgrade).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "about.update.confirmSubmit" }));

    await waitFor(() => expect(mocks.startSystemUpdateUpgrade).toHaveBeenCalledWith("v0.1.86"));
    await waitFor(() => expect(screen.getByText("about.update.restarting")).toBeVisible(), { timeout: 2000 });
    await waitFor(() => expect(screen.getByText("about.update.success")).toBeVisible(), { timeout: 6000 });
    expect(screen.getByText("about.update.upToDate")).toBeVisible();
    expect(mocks.fetchVersion).toHaveBeenCalledTimes(2);
    expect(statusMode).toBe("upgraded");
  });

  it("disables upgrade in unsupported environments and shows the reason", async () => {
    mocks.fetchSystemUpdateStatus.mockResolvedValue({
      ...idleStatus,
      systemd_managed: false,
      upgrade_supported: false,
      unsupported_reason: "当前环境不是 systemd 部署",
    });

    render(<AboutPage />);

    await screen.findByText("当前环境不是 systemd 部署");
    fireEvent.click(screen.getByRole("button", { name: "about.update.check" }));
    await screen.findByText("v0.1.86");
    expect(screen.getByRole("button", { name: "about.update.upgradeNow" })).toBeDisabled();
  });

  it("shows backend error messages when checking fails", async () => {
    mocks.checkSystemUpdate.mockRejectedValue(new Error("网络连接失败，请检查服务器网络或代理设置"));

    render(<AboutPage />);
    await screen.findAllByText("0.1.85");

    fireEvent.click(screen.getByRole("button", { name: "about.update.check" }));

    await screen.findByText("网络连接失败，请检查服务器网络或代理设置");
  });

  it("shows an error when the upgrade does not take effect", async () => {
    let firstPoll = true;
    mocks.fetchSystemUpdateStatus.mockImplementation(async () => {
      if (!firstPoll) {
        return idleStatus;
      }
      return idleStatus;
    });
    mocks.startSystemUpdateUpgrade.mockImplementation(async () => {
      firstPoll = false;
      return { from_version: "0.1.85", to_version: "v0.1.86", restarting: true };
    });

    render(<AboutPage />);
    await screen.findAllByText("0.1.85");
    fireEvent.click(screen.getByRole("button", { name: "about.update.check" }));
    await screen.findByText("v0.1.86");
    fireEvent.click(screen.getByRole("button", { name: "about.update.upgradeNow" }));
    fireEvent.click(screen.getByRole("button", { name: "about.update.confirmSubmit" }));

    await waitFor(() => expect(screen.getByText("about.update.notApplied")).toBeVisible(), { timeout: 3000 });
  });
});
