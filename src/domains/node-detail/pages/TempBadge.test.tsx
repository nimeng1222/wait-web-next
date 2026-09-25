import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { TempBadge, ChartPanel } from "./NodeDetailPage";
import { buildTemperatureSeries, HOST_TEMP_UNIT } from "../utils/tempChart";

const labels = { missing: "No data", unsupported: "Unsupported", unavailable: "Unavailable", error: "Read error" };

describe("TempBadge (R4)", () => {
  it("renders 45°C as celsius, not 45%", () => {
    render(<TempBadge value={45} status="ok" labels={labels} />);
    const el = screen.getByTestId("temp-value-celsius");
    expect(el.textContent).toContain("45.0");
    expect(el.textContent).toContain("°C");
    expect(el.textContent).not.toContain("%");
  });

  it("renders 0°C as a real reading", () => {
    render(<TempBadge value={0} status="ok" labels={labels} />);
    expect(screen.getByTestId("temp-value-celsius").textContent).toContain("0.0°C");
  });

  it("renders -10 and 120 without clamping to a percent ring", () => {
    const { rerender } = render(<TempBadge value={-10} status="ok" labels={labels} />);
    expect(screen.getByTestId("temp-value-celsius").textContent).toContain("-10.0°C");
    rerender(<TempBadge value={120} status="ok" labels={labels} />);
    expect(screen.getByTestId("temp-value-celsius").textContent).toContain("120.0°C");
  });

  it("shows status text for missing instead of 0°C", () => {
    render(<TempBadge value={undefined} status="missing" labels={labels} />);
    expect(screen.getByTestId("temp-status-label").textContent).toContain("No data");
    expect(screen.queryByTestId("temp-value-badge")).toBeNull();
  });
});

describe("ChartPanel temperature rendering (R4)", () => {
  it("labels the y axis in °C and plots negative/over-100 samples", () => {
    const series = [
      buildTemperatureSeries(
        [
          { time: "2026-01-01T00:00:00Z", temp: -10, temp_status: "ok" },
          { time: "2026-01-01T00:01:00Z", temp: 0, temp_status: "ok" },
          { time: "2026-01-01T00:02:00Z", temp: 45, temp_status: "ok" },
          { time: "2026-01-01T00:03:00Z", temp: 120, temp_status: "ok" },
        ],
        "Temperature",
      ),
    ];
    render(
      <ChartPanel
        title="Temperature"
        description="Host temperature"
        series={series}
        hours={1}
        onHoursChange={() => {}}
        ySuffix={HOST_TEMP_UNIT}
        fixedMin={-50}
        fixedMax={150}
        loading={false}
        emptyText="No data"
        hoursLabels={{ h1: "1h", h6: "6h", h24: "24h" }}
        locale="en-US"
        loadingText="Loading"
      />,
    );
    // Unit on the axis, not percent.
    expect(screen.getAllByText(/°C/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/%/)).toBeNull();
    // Domain includes -50 and 150 tick labels.
    expect(screen.getByText(/-50/)).toBeTruthy();
    expect(screen.getByText(/150/)).toBeTruthy();
  });

  it("breaks the temperature line across missing samples", () => {
    const series = [
      buildTemperatureSeries(
        [
          { time: "2026-01-01T00:00:00Z", temp: 45, temp_status: "ok" },
          { time: "2026-01-01T00:01:00Z", temp_status: "missing" },
          { time: "2026-01-01T00:02:00Z", temp: 50, temp_status: "ok" },
        ],
        "Temperature",
      ),
    ];
    const { container } = render(
      <ChartPanel
        title="Temperature"
        description="Host temperature"
        series={series}
        hours={1}
        onHoursChange={() => {}}
        ySuffix={HOST_TEMP_UNIT}
        fixedMin={-50}
        fixedMax={150}
        loading={false}
        emptyText="No data"
        hoursLabels={{ h1: "1h", h6: "6h", h24: "24h" }}
        locale="en-US"
        loadingText="Loading"
      />,
    );
    const paths = Array.from(container.querySelectorAll("path"));
    const tempPath = paths.map((p) => p.getAttribute("d") || "").find((d) => d.includes("M "));
    expect(tempPath).toBeTruthy();
    // Two subpaths (two M commands) and no L across the hole.
    expect(tempPath!.match(/M /g)?.length).toBe(2);
  });
});
