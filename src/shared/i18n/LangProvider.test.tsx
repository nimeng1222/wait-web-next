import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import enMessages from "./messages.en";
import zhMessages from "./messages.zh";
import { LangProvider, primeLangMessages, resetLangMessagesForTest, useLang } from "./LangProvider";

function Harness() {
  const { lang, setLang, t } = useLang();
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="label">{t("publicLayout.admin")}</span>
      <button type="button" onClick={() => setLang(lang === "zh" ? "en" : "zh")}>
        toggle
      </button>
    </div>
  );
}

describe("i18n dynamic loading and 1:1 key parity", () => {
  afterEach(() => {
    localStorage.clear();
    resetLangMessagesForTest();
    primeLangMessages("zh", zhMessages);
  });

  it("keeps messages.en.ts and messages.zh.ts keys 100% 1:1 matching", () => {
    const enKeys = Object.keys(enMessages).sort();
    const zhKeys = Object.keys(zhMessages).sort();

    const missingInEn = zhKeys.filter((key) => !(key in enMessages));
    const missingInZh = enKeys.filter((key) => !(key in zhMessages));

    expect(missingInEn).toEqual([]);
    expect(missingInZh).toEqual([]);
    expect(enKeys.length).toBe(zhKeys.length);
  });

  it("dynamically loads English messages on initial boot when saved language is en", async () => {
    resetLangMessagesForTest();
    localStorage.setItem("wait-lang", "en");

    render(
      <LangProvider>
        <Harness />
      </LangProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("label")).toHaveTextContent("Admin"));
    expect(screen.getByTestId("lang")).toHaveTextContent("en");

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    await waitFor(() => expect(screen.getByTestId("label")).toHaveTextContent("后台"));
    expect(screen.getByTestId("lang")).toHaveTextContent("zh");
  });
});
