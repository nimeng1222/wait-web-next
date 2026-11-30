import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveDataRecord, NodeBasicInfo } from "@/domains/home/types";
import { mapNodeBasicInfo } from "@/domains/home/utils/nodeList";
import { mapLiveRecord } from "@/domains/home/utils/liveData";
import { NodeDetailPage } from "./NodeDetailPage";

const state = vi.hoisted(() => ({
  node: undefined as NodeBasicInfo | undefined,
  live: undefined as LiveDataRecord | undefined,
  call: vi.fn(),
}));
vi.mock("@/domains/home/hooks/useHomeNodes", () => ({
  useHomeNodes: () => ({
    nodes: state.node ? [state.node] : [],
    liveData: { online: ["node-a"], data: state.live ? { "node-a": state.live } : {} },
    loading: false, error: null, liveReady: true, liveFresh: true,
  }),
}));
vi.mock("@/app/providers/RpcProvider", () => ({ useRpc: () => ({ call: state.call }) }));
afterEach(cleanup);

const GB = 1024 ** 3;
function renderDetail(options: { historyOnly?: boolean; type?: NodeBasicInfo["traffic_limit_type"] } = {}) {
  state.node = mapNodeBasicInfo({
    uuid: "node-a", traffic_limit: 10 * GB, traffic_reset_type: "month_start",
    traffic_limit_type: options.type ?? "sum",
  });
  state.live = options.historyOnly ? undefined : mapLiveRecord({
    connections: 13, connections_udp: 3,
    net_total_up: 100 * GB, net_total_down: 200 * GB,
    net_cycle_up: GB, net_cycle_down: 2 * GB,
  });
  state.call.mockResolvedValue({ records: { "node-a": [{
    time: "2026-10-23T00:00:00Z", connections: 10, connections_udp: 3,
    net_total_up: 100 * GB, net_total_down: 200 * GB,
  }] } });
  render(<MemoryRouter initialEntries={["/instance/node-a"]}>
    <Routes><Route path="/instance/:uuid" element={<NodeDetailPage />} /></Routes>
  </MemoryRouter>);
}

describe("node metrics (review-2026-10-23 R08/R09/R10)", () => {
  it("uses the cycle quota while preserving lifetime upload/download totals", () => {
    renderDetail();
    expect(screen.getByText("月流量").parentElement).toHaveTextContent("3.00 GB / 10.00 GB");
    expect(screen.getByText("100.00 GB")).toBeInTheDocument();
    expect(screen.getByText("200.00 GB")).toBeInTheDocument();
  });

  it("respects upload-only billing", () => {
    renderDetail({ type: "up" });
    expect(screen.getByText("月流量").parentElement).toHaveTextContent("1.00 GB / 10.00 GB");
  });

  it("counts UDP once for realtime reports", () => {
    renderDetail();
    expect(screen.getByText("连接数").parentElement).toHaveTextContent("连接数13");
  });

  it("keeps persisted TCP-only history counting correctly and does not invent monthly usage", async () => {
    renderDetail({ historyOnly: true });
    await waitFor(() => expect(screen.getByText("连接数").parentElement).toHaveTextContent("连接数13"));
    expect(screen.getByText("月流量").parentElement).toHaveTextContent("月流量—");
    expect(screen.queryByText("300.00 GB / 10.00 GB")).toBeNull();
  });
});
