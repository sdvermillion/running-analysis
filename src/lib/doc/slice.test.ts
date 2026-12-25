import { describe, expect, it } from "vitest";
import { haversineKm } from "@/lib/geo";
import { cropFile, cumulativeKm, fractionalIndexAtKm, locateOnFile, pointAtIndex, splitFile, splitFileMany, splitName } from "./slice";
import type { GpxFile } from "./types";
import { initialWorkspace, workspaceReducer } from "./workspace";

// Points along the equator, 0.01° (about 1.11 km) apart, climbing 10 m each.
const line = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ lat: 0, lon: i * 0.01, elevationM: 100 + i * 10 }));
const file = (extra: Partial<GpxFile> = {}): GpxFile => ({
  id: "f",
  name: "Ridge",
  color: "#abc",
  visible: true,
  segments: [line(5)],
  waypoints: [],
  ...extra,
});
const KM = haversineKm([0, 0], [0, 0.01]);

describe("fractionalIndexAtKm / pointAtIndex", () => {
  const cum = cumulativeKm(line(5));
  it("maps distance to a fractional index and clamps to the line", () => {
    expect(fractionalIndexAtKm(cum, 0)).toBe(0);
    expect(fractionalIndexAtKm(cum, KM * 2.5)).toBeCloseTo(2.5, 6);
    expect(fractionalIndexAtKm(cum, -3)).toBe(0);
    expect(fractionalIndexAtKm(cum, 999)).toBe(4);
  });

  it("interpolates position and elevation, and drops elevation when a neighbour has none", () => {
    const p = pointAtIndex(line(5), 1.5);
    expect(p.lon).toBeCloseTo(0.015, 9);
    expect(p.elevationM).toBeCloseTo(115, 9);
    const gap = pointAtIndex([{ lat: 0, lon: 0, elevationM: 5 }, { lat: 0, lon: 1, elevationM: null }], 0.5);
    expect(gap.elevationM).toBeNull();
  });

  it("interpolates timestamps when both neighbours have one", () => {
    const p = pointAtIndex(
      [
        { lat: 0, lon: 0, elevationM: null, time: "2026-01-01T00:00:00.000Z" },
        { lat: 0, lon: 1, elevationM: null, time: "2026-01-01T00:10:00.000Z" },
      ],
      0.5,
    );
    expect(p.time).toBe("2026-01-01T00:05:00.000Z");
  });
});

describe("cropFile", () => {
  it("trims to the distance range, cutting between points", () => {
    const c = cropFile(file(), KM * 0.5, KM * 2.5)!;
    expect(c.segments).toHaveLength(1);
    expect(c.segments[0].map((p) => +p.lon.toFixed(4))).toEqual([0.005, 0.01, 0.02, 0.025]);
    expect(c.segments[0][0].elevationM).toBeCloseTo(105, 6);
    expect(c.id).toBe("f");
    expect(c.color).toBe("#abc");
  });

  it("gives a length equal to the range", () => {
    const c = cropFile(file(), KM * 0.5, KM * 2.5)!;
    expect(cumulativeKm(c.segments[0]).at(-1)).toBeCloseTo(KM * 2, 4);
  });

  it("does not mind the range being given backwards", () => {
    const a = cropFile(file(), KM, KM * 3)!;
    const b = cropFile(file(), KM * 3, KM)!;
    expect(b.segments).toEqual(a.segments);
  });

  it("keeps anchors inside the range and makes the cut points the new ends", () => {
    const f = file({ segments: [line(7)], anchors: [0, 2, 4, 6] });
    const c = cropFile(f, KM * 1.5, KM * 4.5)!;
    // New points: cut at 1.5, vertices 2, 3, 4, cut at 4.5.
    expect(c.segments[0]).toHaveLength(5);
    expect(c.anchors).toEqual([0, 1, 3, 4]);
  });

  it("keeps an anchor that falls exactly on a cut as the end, not twice", () => {
    const f = file({ segments: [line(7)], anchors: [0, 2, 4, 6] });
    const c = cropFile(f, KM * 2, KM * 4)!;
    // Vertices 2, 3, 4: the anchors at 2 and 4 are the two ends; 3 was never one.
    expect(c.segments[0]).toHaveLength(3);
    expect(c.anchors).toEqual([0, 2]);
  });

  it("leaves anchors off a file that never had any", () => {
    expect(cropFile(file(), KM, KM * 3)!.anchors).toBeUndefined();
  });

  it("keeps anchors strictly increasing, ending on the last vertex", () => {
    const f = file({ segments: [line(9)], anchors: [0, 3, 5, 8] });
    for (const [a, b] of [[0.2, 7.9], [3, 5], [2.9, 5.1], [0, 4]]) {
      const c = cropFile(f, KM * a, KM * b)!;
      const n = c.segments[0].length;
      expect(c.anchors![0]).toBe(0);
      expect(c.anchors!.at(-1)).toBe(n - 1);
      expect(c.anchors!.every((x, i) => i === 0 || x > c.anchors![i - 1])).toBe(true);
    }
  });

  it("removes waypoints whose closest point on the route is outside the range", () => {
    const w = (name: string, lon: number) => ({ lat: 0.0001, lon, elevationM: null, name });
    const f = file({ waypoints: [w("start", 0), w("mid", 0.02), w("end", 0.04)] });
    expect(cropFile(f, KM * 1, KM * 3)!.waypoints.map((x) => x.name)).toEqual(["mid"]);
    expect(cropFile(f, 0, KM * 4)!.waypoints.map((x) => x.name)).toEqual(["start", "mid", "end"]);
  });

  it("returns null for a range that is empty or off the route", () => {
    expect(cropFile(file(), KM, KM)).toBeNull();
    expect(cropFile(file(), 100, 200)).toBeNull();
  });

  it("works across segments and keeps the gap between them", () => {
    const a = [0, 1, 2].map((i) => ({ lat: 0, lon: i * 0.01, elevationM: null }));
    const b = [0, 1, 2].map((i) => ({ lat: 0, lon: 1 + i * 0.01, elevationM: null }));
    const f = file({ segments: [a, b] });
    const c = cropFile(f, KM * 1.5, KM * 2 + haversineKm([0, 0.02], [0, 1]) + KM * 0.5)!;
    expect(c.segments).toHaveLength(2);
    expect(c.segments[0].at(-1)!.lon).toBeCloseTo(0.02, 9);
    expect(c.segments[1][0].lon).toBeCloseTo(1, 9);
    expect(c.anchors).toBeUndefined();
  });

  it("drops a segment that the range doesn't reach", () => {
    const a = [0, 1, 2].map((i) => ({ lat: 0, lon: i * 0.01, elevationM: null }));
    const b = [0, 1, 2].map((i) => ({ lat: 0, lon: 1 + i * 0.01, elevationM: null }));
    const c = cropFile(file({ segments: [a, b] }), 0, KM * 1.5)!;
    expect(c.segments).toHaveLength(1);
    expect(c.segments[0].at(-1)!.lon).toBeCloseTo(0.015, 9);
  });
});

describe("splitFile", () => {
  it("makes two files that share the cut point and together cover the route", () => {
    const [a, b] = splitFile(file(), KM * 1.5, ["a", "b"])!;
    expect(a.segments[0].at(-1)).toEqual(b.segments[0][0]);
    expect(a.segments[0][0].lon).toBe(0);
    expect(b.segments[0].at(-1)!.lon).toBeCloseTo(0.04, 9);
    const total = cumulativeKm(a.segments[0]).at(-1)! + cumulativeKm(b.segments[0]).at(-1)!;
    expect(total).toBeCloseTo(KM * 4, 4);
  });

  it("names the pieces (1/2) and (2/2) and keeps the color and visibility", () => {
    const [a, b] = splitFile(file({ visible: false }), KM * 2, ["a", "b"])!;
    expect([a.id, a.name, b.id, b.name]).toEqual(["a", "Ridge (1/2)", "b", "Ridge (2/2)"]);
    expect([a.color, b.color, a.visible, b.visible]).toEqual(["#abc", "#abc", false, false]);
    expect(splitName("Ridge", 2)).toBe("Ridge (2/2)");
  });

  it("splits the anchors between the pieces, each ending on the cut", () => {
    const f = file({ segments: [line(7)], anchors: [0, 2, 4, 6] });
    const [a, b] = splitFile(f, KM * 3, ["a", "b"])!;
    expect(a.segments[0]).toHaveLength(4);
    expect(a.anchors).toEqual([0, 2, 3]);
    expect(b.segments[0]).toHaveLength(4);
    expect(b.anchors).toEqual([0, 1, 3]);
  });

  it("gives each waypoint to exactly one piece", () => {
    const w = (name: string, lon: number) => ({ lat: 0.0001, lon, elevationM: null, name });
    const f = file({ waypoints: [w("a", 0.005), w("b", 0.03), w("c", 0.04)] });
    const [x, y] = splitFile(f, KM * 2, ["x", "y"])!;
    expect(x.waypoints.map((p) => p.name)).toEqual(["a"]);
    expect(y.waypoints.map((p) => p.name)).toEqual(["b", "c"]);
  });

  it("refuses a cut at or next to either end", () => {
    expect(splitFile(file(), 0, ["a", "b"])).toBeNull();
    expect(splitFile(file(), KM * 4, ["a", "b"])).toBeNull();
    expect(splitFile(file(), KM * 4 - 0.00001, ["a", "b"])).toBeNull();
    expect(splitFile(file(), 99, ["a", "b"])).toBeNull();
  });
});

describe("locateOnFile", () => {
  it("returns the distance along the route of the closest point, and how far off it is", () => {
    const hit = locateOnFile(file(), 0.0002, 0.015)!;
    expect(hit.km).toBeCloseTo(KM * 1.5, 3);
    expect(hit.distanceM).toBeCloseTo(0.0002 * 111320, 0);
    expect(locateOnFile(file(), 0, -1)!.km).toBeCloseTo(0, 6);
  });

  it("uses the crossing that was closest when a route crosses itself", () => {
    // Out east, up, back west across the same spot, so (0, 0.02) is passed twice.
    const loop = [
      { lat: 0, lon: 0, elevationM: null },
      { lat: 0, lon: 0.02, elevationM: null },
      { lat: 0.01, lon: 0.02, elevationM: null },
      { lat: 0.01, lon: 0.01, elevationM: null },
      { lat: -0.01, lon: 0.01, elevationM: null },
      { lat: -0.01, lon: 0.03, elevationM: null },
    ];
    const f = file({ segments: [loop] });
    const cum = cumulativeKm(loop);
    // On the leg that comes back down through (0, 0.01), well away from the first pass.
    const back = locateOnFile(f, 0.005, 0.01005)!;
    expect(back.km).toBeCloseTo(cum[3] + haversineKm([0.01, 0.01], [0.005, 0.01]), 3);
    expect(back.distanceM).toBeLessThan(10);
    // Near the first pass, on the way east.
    expect(locateOnFile(f, 0.0001, 0.005)!.km).toBeCloseTo(haversineKm([0, 0], [0, 0.005]), 3);
  });

  it("is null for a file too short to have a line", () => {
    expect(locateOnFile(file({ segments: [[{ lat: 0, lon: 0, elevationM: null }]] }), 0, 0)).toBeNull();
  });
});

describe("crop and split in the workspace", () => {
  const start = workspaceReducer(initialWorkspace, { type: "add", files: [file({ id: "r" }), file({ id: "o", name: "Other" })] });

  it("crop edits the file in place as one undo step", () => {
    const next = workspaceReducer(start, { type: "crop", id: "r", startKm: KM, endKm: KM * 3 });
    expect(next.files.map((f) => f.id)).toEqual(["r", "o"]);
    expect(next.files[0].segments[0]).toHaveLength(3);
    expect(next.files[1]).toBe(start.files[1]);
    expect(workspaceReducer(next, { type: "undo" }).files).toEqual(start.files);
  });

  it("split replaces the file with its two pieces, in place, as one undo step", () => {
    const next = workspaceReducer(start, { type: "split", id: "r", atKm: KM * 2, ids: ["a", "b"] });
    expect(next.files.map((f) => f.id)).toEqual(["a", "b", "o"]);
    expect(next.activeId).toBe("a");
    const undone = workspaceReducer(next, { type: "undo" });
    expect(undone.files).toEqual(start.files);
    expect(undone.activeId).toBe(start.activeId);
  });

  it("ignores a crop or split that would produce nothing", () => {
    expect(workspaceReducer(start, { type: "crop", id: "r", startKm: 1, endKm: 1 })).toBe(start);
    expect(workspaceReducer(start, { type: "split", id: "r", atKm: 0, ids: ["a", "b"] })).toBe(start);
    expect(workspaceReducer(start, { type: "split", id: "nope", atKm: KM, ids: ["a", "b"] })).toBe(start);
  });
});

describe("splitFileMany", () => {
  it("cuts at every distance, keeping the total length", () => {
    const pieces = splitFileMany(file(), [KM * 1.5, KM * 3], ["a", "b", "c"])!;
    expect(pieces.map((p) => p.id)).toEqual(["a", "b", "c"]);
    const lens = pieces.map((p) => cumulativeKm(p.segments.flat()).at(-1)!);
    expect(lens[0]).toBeCloseTo(KM * 1.5, 4);
    expect(lens[1]).toBeCloseTo(KM * 1.5, 4);
    expect(lens.reduce((a, b) => a + b, 0)).toBeCloseTo(KM * 4, 4);
  });

  it("is one undo step in the workspace", () => {
    const added = workspaceReducer(initialWorkspace, { type: "add", files: [file()] });
    const split = workspaceReducer(added, { type: "splitMany", id: "f", atKms: [KM, KM * 2], ids: ["a", "b", "c"] });
    expect(split.files.map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(workspaceReducer(split, { type: "undo" }).files.map((f) => f.id)).toEqual(["f"]);
  });

  it("returns null when no cut is inside the route", () => {
    expect(splitFileMany(file(), [0, 999], ["a", "b"])).toBeNull();
  });
});
