import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LangProvider } from "@/shared/i18n/LangProvider";
import { NetworkQualityChart } from "./NetworkQualityChart";
import type { PingRecord, PingTaskSummary } from "../utils/latencyChart";

const tasks: PingTaskSummary[] = [
  { id: 1, name: "Telecom", interval: 60, loss: 0, avg: 42 },
  { id: 2, name: "Unicom", interval: 60, loss: 1.2, avg: 68 },
  { id: 3, name: "Mobile", interval: 60, loss: 6, avg: 91 },
];

const records: PingRecord[] = [
  { task_id: 1, time: "2026-08-08T13:00:00Z", value: 40 },
  { task_id: 1, time: "2026-08-08T13:30:00Z", value: 42 },
  { task_id: 2, time: "2026-08-08T13:00:00Z", value: 65 },
  { task_id: 2, time: "2026-08-08T13:30:00Z", value: 68 },
  { task_id: 3, time: "2026-08-08T13:00:00Z", value: 88 },
  { task_id: 3, time: "2026-08-08T13:15:00Z", value: -1 },
  { task_id: 3, time: "2026-08-08T13:30:00Z", value: 91 },
];

class ResizeObserverMock {
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element) {
    const entry = { target, contentRect: DOMRectReadOnly.fromRect({ width: 320, height: 220 }) } as ResizeObserverEntry;
    this.callback([entry], this as unknown as ResizeObserver);
  }

  disconnect() {}
  unobserve() {}
}

describe("NetworkQualityChart shared mode", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fits the shared chart to a mobile container and keeps loss visible", async () => {
    render(
      <LangProvider>
        <NetworkQualityChart mode="shared" tasks={tasks} records={records} hours={1} />
      </LangProvider>,
    );

    const chart = screen.getByRole("img", { name: "随时间变化的 Ping 延迟图表" });
    await waitFor(() => expect(chart).toHaveAttribute("viewBox", "0 0 320 220"));

    expect(chart).toHaveClass("w-full");
    expect(chart.parentElement).toHaveClass("min-w-0", "overflow-hidden");
    expect(chart.getAttribute("class")).not.toContain("w-[900px]");
    expect(screen.getByLabelText("Mobile 丢包")).toBeInTheDocument();
    expect(screen.getByText("6.00%")).toHaveClass("text-red-600");
    expect(screen.getByText("1.20%")).toHaveClass("text-amber-600");
    expect(screen.getByText("0.00%")).toHaveClass("text-emerald-600");
  });
});
