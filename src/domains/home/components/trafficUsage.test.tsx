import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { HomeNodeCard } from "./HomeNodeCard";
import { HomeNodeTable } from "./HomeNodeTable";
import { mapNodeBasicInfo } from "../utils/nodeList";
import { mapLiveRecord } from "../utils/liveData";
import type { NodeBasicInfo } from "../types";

const GB = 1024 ** 3;
const node = mapNodeBasicInfo({
  uuid: "node-a", name: "Node A", traffic_limit: 10 * GB,
  traffic_reset_type: "month_start", expired_at: "2099-01-01",
});
const live = mapLiveRecord({
  client: node.uuid, online: true, time: "2026-10-23T00:00:00Z",
  net_total_up: 100 * GB, net_total_down: 200 * GB,
  net_cycle_up: GB, net_cycle_down: 2 * GB,
});
afterEach(cleanup);

describe("quota views (review-2026-10-23 R08/R09)", () => {
  const cases: Array<[NodeBasicInfo["traffic_limit_type"], string]> = [
    ["sum", "3.00 GB"], ["up", "1.00 GB"], ["down", "2.00 GB"],
    ["max", "2.00 GB"], ["min", "1.00 GB"], [undefined, "2.00 GB"],
  ];

  it.each(cases)("uses cycle traffic and %s billing in the card and table", (type, expected) => {
    const basic = { ...node, traffic_limit_type: type };
    render(<MemoryRouter>
      <HomeNodeCard basic={basic} live={live} online />
      <HomeNodeTable nodes={[basic]} liveData={{ online: [node.uuid], data: { [node.uuid]: live } }} />
    </MemoryRouter>);
    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(screen.getByText(`${expected} / 10.00 GB`)).toBeInTheDocument();
    expect(screen.queryByText("300.00 GB / 10.00 GB")).toBeNull();
  });

  it("updates a memoized card when only the billing direction changes", () => {
    const { rerender } = render(<MemoryRouter>
      <HomeNodeCard basic={{ ...node, traffic_limit_type: "up" }} live={live} online />
    </MemoryRouter>);
    expect(screen.getByText("1.00 GB")).toBeInTheDocument();
    rerender(<MemoryRouter>
      <HomeNodeCard basic={{ ...node, traffic_limit_type: "down" }} live={live} online />
    </MemoryRouter>);
    expect(screen.getByText("2.00 GB")).toBeInTheDocument();
  });

  it("does not replace a zero cycle usage with lifetime totals", () => {
    const reset = { ...live, network: { ...live.network, cycleUp: 0, cycleDown: 0 } };
    render(<MemoryRouter>
      <HomeNodeTable nodes={[node]} liveData={{ online: [node.uuid], data: { [node.uuid]: reset } }} />
    </MemoryRouter>);
    expect(screen.getByText("0 B / 10.00 GB")).toBeInTheDocument();
  });
});
