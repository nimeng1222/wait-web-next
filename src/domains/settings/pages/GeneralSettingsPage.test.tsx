import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GeneralSettingsPage } from "./GeneralSettingsPage";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  refresh: vi.fn(),
  settings: {
    auto_discovery_key: "",
    auto_discovery_key_configured: false,
    geo_ip_enabled: true,
    geo_ip_provider: "ipinfo",
    geo_ip_allow_external: false,
    allow_external_exchange_rates: false,
    record_enabled: true,
    record_preserve_time: 720,
    ping_record_preserve_time: 24,
  },
}));
vi.mock("@/shared/i18n/LangProvider", () => ({ useLang: () => ({ t: (key: string) => key }) }));
vi.mock("@/app/providers/AppStateProvider", () => ({ usePublicInfo: () => ({ refresh: mocks.refresh }) }));
vi.mock("../hooks/useSiteSettings", () => ({
  useSiteSettings: () => ({
    settings: mocks.settings,
    loading: false,
    error: null,
    saving: false,
    save: mocks.save,
  }),
}));

describe("external lookup consent and secret hardening", () => {
  beforeEach(() => {
    mocks.settings = {
      auto_discovery_key: "",
      auto_discovery_key_configured: false,
      geo_ip_enabled: true,
      geo_ip_provider: "ipinfo",
      geo_ip_allow_external: false,
      allow_external_exchange_rates: false,
      record_enabled: true,
      record_preserve_time: 720,
      ping_record_preserve_time: 24,
    };
    mocks.save.mockReset().mockResolvedValue(undefined);
    mocks.refresh.mockReset().mockResolvedValue(undefined);
  });

  it("keeps external IP lookup off until explicitly enabled", async () => {
    render(<GeneralSettingsPage />);
    const consent = screen.getByRole("checkbox", { name: "generalSettings.allowExternalGeoIp" });
    expect(consent).not.toBeChecked();
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(consent);
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ geo_ip_allow_external: true }));
  });

  it("saves browser exchange-rate consent and refreshes public policy", async () => {
    render(<GeneralSettingsPage />);
    const consent = screen.getByRole("checkbox", { name: "generalSettings.allowExternalExchangeRates" });
    expect(consent).not.toBeChecked();
    fireEvent.click(consent);
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ allow_external_exchange_rates: true }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  });

  it("hardens auto_discovery_key input as password with 16-char minimum and clears DOM after save", async () => {
    render(<GeneralSettingsPage />);
    const input = screen.getByLabelText("generalSettings.autoDiscoveryKeyLabel") as HTMLInputElement;
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "new-password");

    fireEvent.change(input, { target: { value: "too-short-12" } });
    fireEvent.click(screen.getByRole("button", { name: "generalSettings.saveAutoDiscovery" }));
    expect(screen.getByText("generalSettings.keyMinLength")).toBeVisible();
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "generalSettings.generateKey" }));
    expect(input.value).toMatch(/^[A-Za-z0-9]{24}$/);

    const generated = input.value;
    fireEvent.click(screen.getByRole("button", { name: "generalSettings.saveAutoDiscovery" }));
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith({ auto_discovery_key: generated });
    });
    await waitFor(() => expect(input).toHaveValue(""));
  });

  it("shows configured badge and clears stored auto_discovery_key via explicit Clear button", async () => {
    mocks.settings = {
      ...mocks.settings,
      auto_discovery_key: "",
      auto_discovery_key_configured: true,
    };

    render(<GeneralSettingsPage />);
    expect(screen.getByText("generalSettings.configured")).toBeVisible();
    expect(screen.getByLabelText("generalSettings.autoDiscoveryKeyLabel")).toHaveAttribute(
      "placeholder",
      "generalSettings.secretUnchanged",
    );

    const clearBtn = screen.getByRole("button", { name: "generalSettings.clearAutoDiscovery" });
    expect(clearBtn).toBeEnabled();
    fireEvent.click(clearBtn);
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith({ auto_discovery_key: "" });
    });
  });
});
