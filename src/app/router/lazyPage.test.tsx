import { StrictMode, Suspense } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RouteErrorBoundary } from "@/shared/ui/RouteErrorBoundary";
import { lazyPage } from "./lazyPage";

// review-2026-11-30 P2-22: verify lazyPage does not permanently latch loadError
// and recovers when RouteErrorBoundary Retry is clicked.
describe("lazyPage retry behavior", () => {
  it("retries loading after an initial failure when RouteErrorBoundary Retry is clicked", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    let attempts = 0;
    const Page = lazyPage(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("chunk load failed");
      }
      return {
        DemoPage: function DemoPage() {
          return <div>Loaded successfully</div>;
        },
      };
    }, "DemoPage");

    render(
      <StrictMode>
        <RouteErrorBoundary copy={{ title: "Err", description: "Failed", retry: "Retry" }}>
          <Suspense fallback={<div>Loading...</div>}>
            <Page />
          </Suspense>
        </RouteErrorBoundary>
      </StrictMode>,
    );

    const retryBtn = await screen.findByRole("button", { name: "Retry" });
    expect(attempts).toBe(1);

    fireEvent.click(retryBtn);
    expect(await screen.findByText("Loaded successfully")).toBeVisible();
    expect(attempts).toBe(2);

    consoleError.mockRestore();
  });

  it("allows preload() to succeed after a previous preload() rejection", async () => {
    let attempts = 0;
    const Page = lazyPage(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("temporary network error");
      }
      return {
        DemoPage: () => <div>Recovered</div>,
      };
    }, "DemoPage");

    await expect(Page.preload()).rejects.toThrow("temporary network error");
    const loaded = await Page.preload();
    expect(typeof loaded).toBe("function");
    expect(attempts).toBe(2);
  });
});
