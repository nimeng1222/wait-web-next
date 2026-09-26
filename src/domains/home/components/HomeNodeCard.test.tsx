import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import type { LiveDataRecord, NodeBasicInfo } from "../types";
import { HomeNodeCard } from "./HomeNodeCard";

const basic: NodeBasicInfo = {
  uuid: "node-a",
  name: "vps-a",
  cpu_name: "cpu",
  virtualization: "kvm",
  arch: "amd64",
  cpu_cores: 2,
  os: "linux",
  kernel_version: "6.1",
  gpu_name: "",
  region: "🌏",
  mem_total: 1024 * 1024 * 1024,
  swap_total: 0,
  disk_total: 20 * 1024 * 1024 * 1024,
  version: "1.0.0",
  weight: 0,
  price: 10,
  tags: "",
  billing_cycle: 30,
  currency: "USD",
  group: "",
  public_remark: "",
  traffic_limit: 0,
  expired_at: "2099-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function makeLive(overrides: Partial<LiveDataRecord> = {}): LiveDataRecord {
  return {
    cpu: { usage: 10 },
    ram: { used: 256 * 1024 * 1024 },
    swap: { used: 0 },
    load: { load1: 0.1, load5: 0.1, load15: 0.1 },
    disk: { used: 5 * 1024 * 1024 * 1024 },
    network: { up: 100, down: 200, totalUp: 1000, totalDown: 2000 },
    connections: { tcp: 10, udp: 1 },
    uptime: 3600,
    process: 80,
    message: "",
    updated_at: "2026-09-26T00:00:00Z",
    ...overrides,
  };
}

function renderCard(live?: LiveDataRecord) {
  return render(
    <MemoryRouter>
      <HomeNodeCard basic={basic} live={live} online />
    </MemoryRouter>,
  );
}

describe("HomeNodeCard temperature row", () => {
  it("shows the temperature row when the reading is ok", () => {
    renderCard(makeLive({ temp: 45, temp_status: "ok" }));
    expect(screen.getByText("温度")).toBeInTheDocument();
    expect(screen.getByText("45.0°C")).toBeInTheDocument();
  });

  it("shows a real 0°C reading", () => {
    renderCard(makeLive({ temp: 0, temp_status: "ok" }));
    expect(screen.getByText("温度")).toBeInTheDocument();
    expect(screen.getByText("0.0°C")).toBeInTheDocument();
  });

  it.each(["missing", "unsupported", "unavailable", "error"])(
    "hides the temperature row when temp_status is %s",
    (temp_status) => {
      renderCard(makeLive({ temp_status }));
      expect(screen.queryByText("温度")).toBeNull();
    },
  );

  it("hides the temperature row when fields are missing", () => {
    renderCard(makeLive());
    expect(screen.queryByText("温度")).toBeNull();
  });

  it("hides the temperature row when status is ok but no finite value is present", () => {
    renderCard(makeLive({ temp: Number.NaN, temp_status: "ok" }));
    expect(screen.queryByText("温度")).toBeNull();
    renderCard(makeLive({ temp_status: "ok" }));
    expect(screen.queryByText("温度")).toBeNull();
  });
});
