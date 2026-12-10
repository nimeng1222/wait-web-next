import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { PublicLayout } from "./PublicLayout";

const mocks = vi.hoisted(() => ({
  publicInfo: null as null | { sitename: string; private_site: boolean },
  publicLoading: false,
  publicError: null as string | null,
  refreshPublicInfo: vi.fn(),
  session: { logged_in: false, username: "Guest" },
  sessionLoading: false,
}));

vi.mock("@/app/providers/AppStateProvider", () => ({
  useAppState: () => ({
    publicInfo: mocks.publicInfo,
    publicLoading: mocks.publicLoading,
    publicError: mocks.publicError,
    refreshPublicInfo: mocks.refreshPublicInfo,
    session: mocks.session,
    sessionLoading: mocks.sessionLoading,
  }),
}));

vi.mock("@/app/providers/RpcProvider", () => ({
  useRpc: () => ({
    connectionState: RPC2ConnectionState.DISCONNECTED,
  }),
}));

vi.mock("@/shared/ui/ThemeSwitcher", () => ({
  ThemeSwitcher: () => <div data-testid="theme-switcher" />,
}));

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<div>dashboard-outlet</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("PublicLayout fail-closed guard (W-L1)", () => {
  beforeEach(() => {
    mocks.publicInfo = null;
    mocks.publicLoading = false;
    mocks.publicError = null;
    mocks.refreshPublicInfo.mockReset().mockResolvedValue(undefined);
    mocks.session = { logged_in: false, username: "Guest" };
    mocks.sessionLoading = false;
  });

  it("does not render dashboard outlet while /api/public is loading", () => {
    mocks.publicLoading = true;
    renderLayout();

    expect(screen.queryByText("dashboard-outlet")).toBeNull();
  });

  it("fails closed when /api/public fails and exposes a retry action", () => {
    mocks.publicLoading = false;
    mocks.publicInfo = null;
    mocks.publicError = "network error";
    renderLayout();

    expect(screen.queryByText("dashboard-outlet")).toBeNull();
    expect(screen.getByText("network error")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(mocks.refreshPublicInfo).toHaveBeenCalledTimes(1);
  });

  it("renders dashboard outlet once /api/public confirms public site", () => {
    mocks.publicInfo = { sitename: "Wait", private_site: false };
    renderLayout();

    expect(screen.getByText("dashboard-outlet")).toBeVisible();
  });
});
