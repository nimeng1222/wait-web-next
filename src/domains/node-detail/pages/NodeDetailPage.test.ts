import { describe, expect, it } from "vitest";

import type { LiveData } from "@/domains/home/types";
import { getNodeStatus, nearestPoint, pointTolerance, type ChartPoint } from "../utils/chart";

const point = (time: number, value: number): ChartPoint => ({ time, value, label: String(time) });

describe("node detail status", () => {
  const liveData: LiveData = {
    online: ["node-a", "node-b"],
    data: {
      "node-a": {} as LiveData["data"][string],
      "node-b": {} as LiveData["data"][string],
      "node-c": {} as LiveData["data"][string],
    },
  };

  it("keeps every node status independent from the selected node", () => {
    expect(getNodeStatus("node-a", true, liveData)).toBe("online");
    expect(getNodeStatus("node-b", true, liveData)).toBe("online");
    expect(getNodeStatus("node-c", true, liveData)).toBe("offline");
  });

  it("uses unknown while the snapshot is not ready or has no node record", () => {
    expect(getNodeStatus("node-a", false, liveData)).toBe("unknown");
    expect(getNodeStatus("node-missing", true, liveData)).toBe("unknown");
  });
});

describe("chart nearest point", () => {
  const points = [point(0, 1), point(60_000, 2), point(120_000, 3)];

  it("returns the nearest sample", () => {
    expect(nearestPoint(points, 70_000)).toEqual(points[1]);
  });

  it("does not reuse a stale sample across a large gap", () => {
    expect(nearestPoint(points, 500_000)).toBeUndefined();
  });

  it("uses the chart sampling interval for a sparse series", () => {
    const sparse = [point(0, 1)];
    expect(nearestPoint(sparse, 500_000, pointTolerance(points))).toBeUndefined();
  });
});
