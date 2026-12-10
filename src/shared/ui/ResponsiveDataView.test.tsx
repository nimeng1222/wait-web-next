import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ResponsiveDataView } from "./ResponsiveDataView";

describe("ResponsiveDataView single-tree mounting", () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  function stubMatchMedia(matches: boolean) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  }

  it("mounts only the desktop subtree when matchMedia matches desktop", () => {
    stubMatchMedia(true);
    render(<ResponsiveDataView mobile={<div>mobile-tree</div>} desktop={<div>desktop-tree</div>} />);

    expect(screen.getByText("desktop-tree")).toBeInTheDocument();
    expect(screen.queryByText("mobile-tree")).toBeNull();
  });

  it("mounts only the mobile subtree when matchMedia does not match desktop", () => {
    stubMatchMedia(false);
    render(<ResponsiveDataView mobile={<div>mobile-tree</div>} desktop={<div>desktop-tree</div>} />);

    expect(screen.getByText("mobile-tree")).toBeInTheDocument();
    expect(screen.queryByText("desktop-tree")).toBeNull();
  });

  it("falls back safely to desktop when window.matchMedia is undefined", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    render(<ResponsiveDataView mobile={<div>mobile-tree</div>} desktop={<div>desktop-tree</div>} />);

    expect(screen.getByText("desktop-tree")).toBeInTheDocument();
    expect(screen.queryByText("mobile-tree")).toBeNull();
  });
});
