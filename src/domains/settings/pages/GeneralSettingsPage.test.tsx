import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GeneralSettingsPage } from "./GeneralSettingsPage";

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn() }));
vi.mock("@/shared/i18n/LangProvider", () => ({ useLang: () => ({ t: (key: string) => key }) }));
vi.mock("@/app/providers/AppStateProvider", () => ({ usePublicInfo: () => ({ refresh: mocks.refresh }) }));
vi.mock("../hooks/useSiteSettings", () => ({
  useSiteSettings: () => ({
    settings: { auto_discovery_key: "", geo_ip_enabled: true, geo_ip_provider: "ipinfo", geo_ip_allow_external: false, allow_external_exchange_rates: false, record_enabled: true, record_preserve_time: 720, ping_record_preserve_time: 24 },
    loading: false, error: null, saving: false, save: mocks.save,
  }),
}));

describe("external lookup consent", () => {
  beforeEach(() => { mocks.save.mockReset().mockResolvedValue(undefined); mocks.refresh.mockReset().mockResolvedValue(undefined); });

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
});
