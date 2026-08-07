import { afterEach, describe, expect, it, vi } from "vitest";

import { copyText } from "./clipboard";

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const originalExecCommand = Object.getOwnPropertyDescriptor(document, "execCommand");

afterEach(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
  if (originalExecCommand) {
    Object.defineProperty(document, "execCommand", originalExecCommand);
  } else {
    Reflect.deleteProperty(document, "execCommand");
  }
  vi.restoreAllMocks();
});

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
}

function setExecCommand(copyResult: boolean) {
  const execCommand = vi.fn(() => copyResult);
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: execCommand,
  });
  return execCommand;
}

describe("copyText", () => {
  it("uses the Clipboard API when permission is available", async () => {
    const writeText = vi.fn(async () => undefined);
    const execCommand = setExecCommand(true);
    setClipboard(writeText);

    await copyText("secret");

    expect(writeText).toHaveBeenCalledWith("secret");
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("falls back when Clipboard API rejects", async () => {
    setClipboard(vi.fn(async () => Promise.reject(new Error("denied"))));
    const execCommand = setExecCommand(true);

    await copyText("one-time-token");

    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("rejects when both copy paths fail and still removes the temporary field", async () => {
    setClipboard(vi.fn(async () => Promise.reject(new Error("denied"))));
    setExecCommand(false);

    await expect(copyText("one-time-token")).rejects.toThrow("Clipboard copy was rejected");
    expect(document.querySelector("textarea")).toBeNull();
  });
});
