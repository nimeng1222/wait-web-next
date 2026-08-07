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
