import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationChannelsPage } from "./NotificationChannelsPage";

const mocks = vi.hoisted(() => ({
  fetchNotificationChannels: vi.fn(),
  saveNotificationChannel: vi.fn(),
  deleteNotificationChannel: vi.fn(),
}));

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({ t: (key: string) => key }),
}));

vi.mock("@/domains/settings/api", () => ({
  fetchNotificationChannels: mocks.fetchNotificationChannels,
  saveNotificationChannel: mocks.saveNotificationChannel,
  deleteNotificationChannel: mocks.deleteNotificationChannel,
}));

const inventory = {
  sources: ["offline", "load", "traffic"],
  routes: [
    {
      id: 1,
      source: "offline",
      rule_id: "",
      enabled: true,
      providers: ["telegram", "email"],
      escalation_providers: ["webhook"],
      escalation_minutes: 20,
      cooldown_seconds: 600,
      created_at: null,
      updated_at: null,
    },
  ],
  providers: [
    { name: "telegram", configured: true, has_secrets: true },
    { name: "email", configured: true, has_secrets: true },
    { name: "webhook", configured: false, has_secrets: false },
  ],
};

// load 的规则覆盖路由（rule_id=7），用于删除/判重回归。
const ruleOverrideInventory = {
  sources: ["offline", "load", "traffic"],
  routes: [
    {
      id: 2,
      source: "load",
      rule_id: "7",
      enabled: true,
      providers: ["telegram"],
      escalation_providers: [],
      escalation_minutes: 0,
      cooldown_seconds: 0,
      created_at: null,
      updated_at: null,
    },
  ],
  providers: [
    { name: "telegram", configured: true, has_secrets: true },
    { name: "email", configured: true, has_secrets: true },
    { name: "webhook", configured: false, has_secrets: false },
  ],
};

// 渠道链与升级渠道两个编辑区渲染结构相同，按各自标题文案定位作用域。
function chainEditor() {
  const heading = screen.getByText("notificationChannels.fieldProviders");
  return heading.parentElement!.parentElement!;
}

function escalationEditor() {
  const heading = screen.getByText("notificationChannels.fieldEscalation");
  return heading.parentElement!.parentElement!;
}

function findCheckbox(scope: HTMLElement, name: string) {
  const box = within(scope).getAllByRole("checkbox").find((item) => item.closest("label")?.textContent?.includes(name));
  if (!box) {
    throw new Error(`no checkbox for ${name}`);
  }
  return box;
}

describe("NotificationChannelsPage", () => {
  beforeEach(() => {
    mocks.fetchNotificationChannels.mockReset().mockResolvedValue(inventory);
    mocks.saveNotificationChannel.mockReset().mockResolvedValue(undefined);
    mocks.deleteNotificationChannel.mockReset().mockResolvedValue(undefined);
  });

  it("renders the ordered chain and escalation channel", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });

    await waitFor(() => {
      expect(mocks.fetchNotificationChannels).toHaveBeenCalled();
    });
    expect(screen.getAllByText("1. telegram → 2. email").length).toBeGreaterThan(0);
    expect(screen.getAllByText("webhook").length).toBeGreaterThan(0);
    expect(screen.getAllByText("20").length).toBeGreaterThan(0);
  });

  it("saves a new route with the selected providers in order", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "load" } });
    // load 支持规则覆盖：填数字规则 id。
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldRuleID/), { target: { value: "7" } });

    // 从可用渠道里勾选 telegram 与 email：勾选顺序即渠道链顺序。
    const chainSection = chainEditor();
    fireEvent.click(findCheckbox(chainSection, "telegram"));
    fireEvent.click(findCheckbox(chainSection, "email"));

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.save" }));

    await waitFor(() => {
      expect(mocks.saveNotificationChannel).toHaveBeenCalledWith("load", {
        rule_id: "7",
        enabled: true,
        providers: ["telegram", "email"],
        escalation_providers: [],
        escalation_minutes: 0,
        cooldown_seconds: 0,
      });
    });
  });

  it("rejects a route without providers before calling the API", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "load" } });
    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.save" }));

    expect(await screen.findByText("notificationChannels.selectProvidersError")).toBeTruthy();
    expect(mocks.saveNotificationChannel).not.toHaveBeenCalled();
  });

  it("rejects escalation channels without an escalation window", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "load" } });
    fireEvent.click(findCheckbox(chainEditor(), "telegram"));
    fireEvent.click(findCheckbox(escalationEditor(), "webhook"));
    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.save" }));

    expect(await screen.findByText("notificationChannels.escalationWithoutMinutesError")).toBeTruthy();
    expect(mocks.saveNotificationChannel).not.toHaveBeenCalled();
  });

  it("rejects a non-numeric rule override before calling the API", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "load" } });
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldRuleID/), { target: { value: "abc" } });
    fireEvent.click(findCheckbox(chainEditor(), "telegram"));
    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.save" }));

    expect(await screen.findByText("notificationChannels.ruleIDError")).toBeTruthy();
    expect(mocks.saveNotificationChannel).not.toHaveBeenCalled();
  });

  it("deletes a default-chain route without passing rule_id", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole("button", { name: "notificationChannels.delete" })[0]);
    await waitFor(() => {
      expect(mocks.deleteNotificationChannel).toHaveBeenCalledWith("offline", "");
    });
    confirmSpy.mockRestore();
  });

  it("deletes a rule-override route with its rule_id", async () => {
    mocks.fetchNotificationChannels.mockResolvedValue(ruleOverrideInventory);
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole("button", { name: "notificationChannels.delete" })[0]);
    await waitFor(() => {
      expect(mocks.deleteNotificationChannel).toHaveBeenCalledWith("load", "7");
    });
    confirmSpy.mockRestore();
  });

  it("keeps rule-override sources in the create dropdown when a route already exists", async () => {
    mocks.fetchNotificationChannels.mockResolvedValue({
      sources: ["load", "synthetic", "traffic"],
      routes: [
        { id: 2, source: "load", rule_id: "", enabled: true, providers: ["telegram"], escalation_providers: [], escalation_minutes: 0, cooldown_seconds: 0, created_at: null, updated_at: null },
        { id: 3, source: "synthetic", rule_id: "3", enabled: true, providers: ["telegram"], escalation_providers: [], escalation_minutes: 0, cooldown_seconds: 0, created_at: null, updated_at: null },
      ],
      providers: [{ name: "telegram", configured: true, has_secrets: true }],
    });
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    const select = screen.getByLabelText(/notificationChannels\.fieldSource/);
    expect(within(select).getByRole("option", { name: "load" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "synthetic" })).toBeInTheDocument();
  });

  it("hides non-override sources that already have a route from the create dropdown", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    const select = screen.getByLabelText(/notificationChannels\.fieldSource/);
    expect(within(select).queryByRole("option", { name: "offline" })).toBeNull();
    expect(within(select).getByRole("option", { name: "traffic" })).toBeInTheDocument();
  });

  it("rejects an exact duplicate (source, rule_id) before calling the API", async () => {
    mocks.fetchNotificationChannels.mockResolvedValue(ruleOverrideInventory);
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "load" } });
    fireEvent.change(screen.getByLabelText(/notificationChannels\.fieldRuleID/), { target: { value: "7" } });
    fireEvent.click(findCheckbox(chainEditor(), "telegram"));
    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.save" }));

    expect(await screen.findByText("notificationChannels.duplicateRouteError")).toBeTruthy();
    expect(mocks.saveNotificationChannel).not.toHaveBeenCalled();
  });

  it("edits an existing route and reorders the chain", async () => {
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole("button", { name: "notificationChannels.edit" })[0]);
    // email 上移一位：email → telegram。
    fireEvent.click(screen.getAllByRole("button", { name: "notificationChannels.moveUp" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.save" }));

    await waitFor(() => {
      expect(mocks.saveNotificationChannel).toHaveBeenCalledWith("offline", {
        rule_id: "",
        enabled: true,
        providers: ["email", "telegram"],
        escalation_providers: ["webhook"],
        escalation_minutes: 20,
        cooldown_seconds: 600,
      });
    });
  });

  // review-2026-11-30 P2-22 & P3 / review-2026-12-10: dialog-scoped error banner, ruleID clearing on source change, single-tree mobile/desktop rendering.
  it("renders validation errors inside the dialog, clears ruleID when switching to non-override source, and displays rule_id", async () => {
    mocks.fetchNotificationChannels.mockResolvedValue(ruleOverrideInventory);
    render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());

    // Desktop table mounts alone under single-tree ResponsiveDataView and displays rule_id (#7)
    expect(screen.getAllByText(/#7/)).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "notificationChannels.addRule" }));
    const dialog = screen.getByRole("dialog");

    // Enter a ruleID for load, then switch to traffic (non-override source) -> ruleID must be cleared on submit
    fireEvent.change(within(dialog).getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "load" } });
    fireEvent.change(within(dialog).getByLabelText(/notificationChannels\.fieldRuleID/), { target: { value: "99" } });
    fireEvent.change(within(dialog).getByLabelText(/notificationChannels\.fieldSource/), { target: { value: "traffic" } });

    // Submit without providers -> error appears INSIDE dialog
    fireEvent.click(within(dialog).getByRole("button", { name: "notificationChannels.save" }));
    expect(await within(dialog).findByText("notificationChannels.selectProvidersError")).toBeVisible();

    // Select telegram and submit -> rule_id must be "" (not "99")
    fireEvent.click(findCheckbox(chainEditor(), "telegram"));
    fireEvent.click(within(dialog).getByRole("button", { name: "notificationChannels.save" }));
    await waitFor(() => {
      expect(mocks.saveNotificationChannel).toHaveBeenCalledWith("traffic", {
        rule_id: "",
        enabled: true,
        providers: ["telegram"],
        escalation_providers: [],
        escalation_minutes: 0,
        cooldown_seconds: 0,
      });
    });
  });

  it("displays rule_id on mobile cards without mounting desktop table when viewport is narrow", async () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        media: "(min-width: 768px)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
    try {
      mocks.fetchNotificationChannels.mockResolvedValue(ruleOverrideInventory);
      render(<NotificationChannelsPage />, { wrapper: MemoryRouter });
      await waitFor(() => expect(mocks.fetchNotificationChannels).toHaveBeenCalled());
      expect(screen.getAllByText(/#7/)).toHaveLength(1);
      expect(document.querySelector("table")).toBeNull();
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });
});
