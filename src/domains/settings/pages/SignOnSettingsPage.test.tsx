import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignOnSettingsPage } from "./SignOnSettingsPage";

// review-2026-11-30 P1-13: unit tests for masked secret sentinel round-tripping in SignOnSettingsPage.
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  fetchOidcProviderDefinitions: vi.fn(),
  fetchOidcProviderConfig: vi.fn(),
  saveOidcProviderConfig: vi.fn(),
}));

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({ t: (key: string) => key }),
}));

vi.mock("../hooks/useSiteSettings", () => ({
  useSiteSettings: () => ({
    settings: {
      disable_password_login: false,
      o_auth_enabled: true,
      o_auth_provider: "github",
      api_key: "",
    },
    loading: false,
    error: null,
    saving: false,
    save: mocks.save,
  }),
}));

vi.mock("../api", () => ({
  fetchOidcProviderDefinitions: mocks.fetchOidcProviderDefinitions,
  fetchOidcProviderConfig: mocks.fetchOidcProviderConfig,
  saveOidcProviderConfig: mocks.saveOidcProviderConfig,
}));

describe("SignOnSettingsPage masked credentials", () => {
  beforeEach(() => {
    mocks.save.mockReset().mockResolvedValue(undefined);
    mocks.fetchOidcProviderDefinitions.mockReset().mockResolvedValue({
      github: [
        { name: "client_id", required: true, type: "string", options: "", default: "", help: "" },
        { name: "client_secret", required: true, type: "string", options: "", default: "", help: "" },
      ],
    });
    mocks.fetchOidcProviderConfig.mockReset().mockResolvedValue({
      name: "github",
      addition: JSON.stringify({ client_id: "gh-id-123", client_secret: "__masked__" }),
    });
    mocks.saveOidcProviderConfig.mockReset().mockResolvedValue(undefined);
  });

  it("renders masked secret as empty password input and re-injects __masked__ on save", async () => {
    render(<SignOnSettingsPage />);

    const secretInput = await screen.findByLabelText("client_secret *");
    await waitFor(() => expect(secretInput).toHaveAttribute("placeholder", "signOn.secretUnchanged"));
    expect(secretInput).toHaveValue("");
    expect(secretInput).toHaveAttribute("type", "password");
    expect(screen.queryByDisplayValue("__masked__")).toBeNull();

    // Update client_id while leaving masked client_secret blank: required check passes and __masked__ is sent.
    const clientIdInput = screen.getByLabelText("client_id *");
    fireEvent.change(clientIdInput, { target: { value: "gh-id-456" } });
    fireEvent.click(screen.getByRole("button", { name: "signOn.saveProviderConfig" }));

    await waitFor(() => {
      expect(mocks.saveOidcProviderConfig).toHaveBeenCalledWith({
        name: "github",
        addition: JSON.stringify({ client_id: "gh-id-456", client_secret: "__masked__" }),
      });
    });
  });

  it("clears newly entered plaintext secret after successful save and preserves it via __masked__ on next save", async () => {
    mocks.fetchOidcProviderConfig.mockReset().mockResolvedValue({
      name: "github",
      addition: JSON.stringify({ client_id: "gh-id-123", client_secret: "" }),
    });

    render(<SignOnSettingsPage />);

    const secretInput = await screen.findByLabelText("client_secret *");
    await waitFor(() => expect(screen.getByLabelText("client_id *")).toHaveValue("gh-id-123"));
    expect(secretInput).toHaveValue("");
    expect(secretInput).not.toHaveAttribute("placeholder", "signOn.secretUnchanged");

    // Empty unmasked required field must fail validation
    fireEvent.click(screen.getByRole("button", { name: "signOn.saveProviderConfig" }));
    expect(mocks.saveOidcProviderConfig).not.toHaveBeenCalled();

    // Enter plaintext secret and save
    fireEvent.change(secretInput, { target: { value: "super-secret-value" } });
    fireEvent.click(screen.getByRole("button", { name: "signOn.saveProviderConfig" }));

    await waitFor(() => {
      expect(mocks.saveOidcProviderConfig).toHaveBeenNthCalledWith(1, {
        name: "github",
        addition: JSON.stringify({ client_id: "gh-id-123", client_secret: "super-secret-value" }),
      });
    });

    // Plaintext cleared from DOM, placeholder reflects stored credential
    await waitFor(() => expect(secretInput).toHaveValue(""));
    expect(secretInput).toHaveAttribute("placeholder", "signOn.secretUnchanged");

    // Follow-up save without re-entering secret sends __masked__
    fireEvent.click(screen.getByRole("button", { name: "signOn.saveProviderConfig" }));
    await waitFor(() => {
      expect(mocks.saveOidcProviderConfig).toHaveBeenNthCalledWith(2, {
        name: "github",
        addition: JSON.stringify({ client_id: "gh-id-123", client_secret: "__masked__" }),
      });
    });
  });

  it("generates a wait- prefixed API key with uniform random characters", async () => {
    render(<SignOnSettingsPage />);
    await screen.findByLabelText("client_secret *");

    fireEvent.click(screen.getByRole("button", { name: "signOn.generateApiKey" }));
    const apiKeyInput = screen.getByLabelText("signOn.apiKeyLabel") as HTMLInputElement;
    expect(apiKeyInput.value).toMatch(/^wait-[A-Za-z0-9]{32}$/);
  });
});
