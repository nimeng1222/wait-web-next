import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationSettingsPage } from "./NotificationSettingsPage";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  fetchMessageSenderDefinitions: vi.fn(),
  fetchMessageSenderConfig: vi.fn(),
  saveMessageSenderConfig: vi.fn(),
  sendNotificationTestMessage: vi.fn(),
}));

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({ t: (key: string) => key }),
}));

vi.mock("../hooks/useSiteSettings", () => ({
  useSiteSettings: () => ({
    settings: {
      expire_notification_lead_days: 7,
      traffic_limit_percentage: 80,
      notification_template: "",
      notification_method: "none",
      notification_enabled: false,
      expire_notification_enabled: false,
      login_notification: false,
    },
    loading: false,
    error: null,
    saving: false,
    save: mocks.save,
  }),
}));

vi.mock("../api", () => ({
  fetchMessageSenderDefinitions: mocks.fetchMessageSenderDefinitions,
  fetchMessageSenderConfig: mocks.fetchMessageSenderConfig,
  saveMessageSenderConfig: mocks.saveMessageSenderConfig,
  sendNotificationTestMessage: mocks.sendNotificationTestMessage,
}));

describe("NotificationSettingsPage numeric thresholds", () => {
  beforeEach(() => {
    mocks.save.mockReset().mockResolvedValue(undefined);
    mocks.fetchMessageSenderDefinitions.mockReset().mockResolvedValue({});
    mocks.fetchMessageSenderConfig.mockReset().mockResolvedValue({ name: "none", addition: "{}" });
    mocks.saveMessageSenderConfig.mockReset().mockResolvedValue(undefined);
    mocks.sendNotificationTestMessage.mockReset().mockResolvedValue(undefined);
  });

  it("keeps multi-digit drafts local and saves both values once", async () => {
    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });
    const leadDays = screen.getByLabelText("notificationSettings.leadDaysLabel");
    const traffic = screen.getByLabelText("notificationSettings.trafficThresholdLabel");

    fireEvent.change(leadDays, { target: { value: "14" } });
    fireEvent.change(traffic, { target: { value: "85.5" } });

    expect(leadDays).toHaveValue(14);
    expect(traffic).toHaveValue(85.5);
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "notificationSettings.saveThresholds" }));
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledTimes(1);
      expect(mocks.save).toHaveBeenCalledWith({
        expire_notification_lead_days: 14,
        traffic_limit_percentage: 85.5,
      });
    });
  });

  it("rejects invalid drafts without sending a request", () => {
    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });
    fireEvent.change(screen.getByLabelText("notificationSettings.leadDaysLabel"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("notificationSettings.trafficThresholdLabel"), { target: { value: "101" } });
    fireEvent.click(screen.getByRole("button", { name: "notificationSettings.saveThresholds" }));

    expect(screen.getByText("notificationSettings.invalidThresholds")).toBeVisible();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

describe("NotificationSettingsPage masked credentials", () => {
  beforeEach(() => {
    mocks.save.mockReset().mockResolvedValue(undefined);
    mocks.fetchMessageSenderDefinitions.mockReset().mockResolvedValue({
      telegram: [
        { name: "bot_token", required: true, type: "string", options: "", default: "", help: "" },
        { name: "chat_id", required: true, type: "string", options: "", default: "", help: "" },
      ],
    });
    mocks.fetchMessageSenderConfig.mockReset().mockResolvedValue({
      name: "telegram",
      addition: JSON.stringify({ bot_token: "__masked__", chat_id: "-100" }),
      secrets_configured: true,
    });
    mocks.saveMessageSenderConfig.mockReset().mockResolvedValue(undefined);
    mocks.sendNotificationTestMessage.mockReset().mockResolvedValue(undefined);
  });

  it("renders masked credentials as an empty password field and keeps the sentinel on save", async () => {
    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });

    const token = await screen.findByLabelText("bot_token *");
    // 掩码不明文展示：输入框为空，仅以占位符说明"未修改"。
    await waitFor(() => expect(token).toHaveAttribute("placeholder", "notificationSettings.secretUnchanged"));
    expect(token).toHaveValue("");
    expect(token).toHaveAttribute("type", "password");
    expect(token).toHaveAttribute("autocomplete", "new-password");

    // 未修改敏感字段时保存，回传掩码哨兵让服务端保留旧值。
    fireEvent.click(screen.getByRole("button", { name: "notificationSettings.saveChannelConfig" }));
    await waitFor(() => {
      expect(mocks.saveMessageSenderConfig).toHaveBeenCalledWith({
        name: "telegram",
        addition: JSON.stringify({ bot_token: "__masked__", chat_id: "-100" }),
      });
    });
  });

  it("sends the edited credential instead of the sentinel and clears plaintext after save", async () => {
    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });

    const token = await screen.findByLabelText("bot_token *");
    await waitFor(() => expect(token).toHaveAttribute("placeholder", "notificationSettings.secretUnchanged"));
    fireEvent.change(token, { target: { value: "new-token" } });
    fireEvent.click(screen.getByRole("button", { name: "notificationSettings.saveChannelConfig" }));

    await waitFor(() => {
      expect(mocks.saveMessageSenderConfig).toHaveBeenCalledWith({
        name: "telegram",
        addition: JSON.stringify({ bot_token: "new-token", chat_id: "-100" }),
      });
    });

    // review-2026-11-30 P1-13: plaintext must be cleared from DOM after successful save,
    // and a follow-up save must re-inject __masked__.
    await waitFor(() => expect(token).toHaveValue(""));
    expect(token).toHaveAttribute("placeholder", "notificationSettings.secretUnchanged");

    fireEvent.click(screen.getByRole("button", { name: "notificationSettings.saveChannelConfig" }));
    await waitFor(() => {
      expect(mocks.saveMessageSenderConfig).toHaveBeenNthCalledWith(2, {
        name: "telegram",
        addition: JSON.stringify({ bot_token: "__masked__", chat_id: "-100" }),
      });
    });
  });

  it("treats server-declared credential fields as secrets even when the name does not look like one", async () => {
    mocks.fetchMessageSenderDefinitions.mockReset().mockResolvedValue({
      webhook: [
        { name: "url", required: true, type: "string", options: "", default: "", help: "" },
        { name: "method", required: false, type: "string", options: "", default: "GET", help: "" },
      ],
    });
    // R3：webhook 的 url 内嵌 token，字段名不含 secret/token/key/password，
    // 必须由服务端的 masked_fields 标记为凭据。
    mocks.fetchMessageSenderConfig.mockReset().mockResolvedValue({
      name: "webhook",
      addition: JSON.stringify({ url: "__masked__", method: "POST" }),
      secrets_configured: true,
      masked_fields: ["url"],
    });

    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });
    const url = await screen.findByLabelText("url *");
    await waitFor(() => expect(url).toHaveAttribute("placeholder", "notificationSettings.secretUnchanged"));
    expect(url).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "notificationSettings.saveChannelConfig" }));
    await waitFor(() => {
      expect(mocks.saveMessageSenderConfig).toHaveBeenCalledWith({
        name: "webhook",
        addition: JSON.stringify({ url: "__masked__", method: "POST" }),
      });
    });
  });

  it("clears prior provider fields when fetching a newly selected provider fails", async () => {
    mocks.fetchMessageSenderDefinitions.mockReset().mockResolvedValue({
      telegram: [
        { name: "bot_token", required: true, type: "string", options: "", default: "", help: "" },
        { name: "chat_id", required: true, type: "string", options: "", default: "", help: "" },
      ],
      email: [
        { name: "chat_id", required: false, type: "string", options: "", default: "", help: "" },
        { name: "password", required: true, type: "string", options: "", default: "", help: "" },
      ],
    });
    mocks.fetchMessageSenderConfig.mockReset().mockImplementation(async (provider: string) => {
      if (provider === "telegram") {
        return {
          name: "telegram",
          addition: JSON.stringify({ bot_token: "__masked__", chat_id: "-100" }),
          secrets_configured: true,
        };
      }
      throw new Error("internal server error");
    });

    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });
    const chatId = await screen.findByLabelText("chat_id *");
    await waitFor(() => expect(chatId).toHaveValue("-100"));

    // Switch to email where fetch fails: prior telegram chat_id must be cleared
    fireEvent.change(screen.getByLabelText("notificationSettings.currentChannel"), { target: { value: "email" } });
    await waitFor(() => expect(screen.getByText("internal server error")).toBeVisible());
    expect(screen.getByLabelText("chat_id")).toHaveValue("");
    expect(screen.getByLabelText("password *")).toHaveAttribute("autocomplete", "new-password");
  });

  it("links to the notification channels, offline, and load rule pages", async () => {
    render(<NotificationSettingsPage />, { wrapper: MemoryRouter });
    const channelsLink = await screen.findByRole("link", { name: "notificationSettings.channelsLink" });
    expect(channelsLink).toHaveAttribute("href", "/admin/notification/channels");
    expect(screen.getByRole("link", { name: "notificationSettings.offlineLink" })).toHaveAttribute("href", "/admin/notification/offline");
    expect(screen.getByRole("link", { name: "notificationSettings.loadLink" })).toHaveAttribute("href", "/admin/notification/load");
  });
});
