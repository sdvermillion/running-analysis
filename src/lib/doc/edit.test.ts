import { describe, expect, it } from "vitest";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import { appendLeg, initTrack, insertAnchor, nearestOnLine, removeAnchor, replaceAnchor } from "./edit";

const p = (lat: number, lon: number, ele: number | null = null): GpxPoint => ({ lat, lon, elevationM: ele });
// A line along the equator: lon 0..4 in whole degrees.
const line = [0, 1, 2, 3, 4].map((x) => p(0, x));

describe("initTrack", () => {
  it("defaults to first/last anchors and rejects malformed anchors", () => {
    expect(initTrack(line).anchors).toEqual([0, 4]);
    expect(initTrack(line, [0, 2, 4]).anchors).toEqual([0, 2, 4]);
    expect(initTrack(line, [0, 3, 2, 4]).anchors).toEqual([0, 4]);
    expect(initTrack(line, [1, 4]).anchors).toEqual([0, 4]);
  });
});

describe("appendLeg", () => {
  it("adds the leg minus its duplicated start and anchors its end", () => {
    const t = appendLeg(initTrack(line), [p(0, 4), p(0, 4.5), p(0, 5)]);
    expect(t.points).toHaveLength(7);
    expect(t.anchors).toEqual([0, 4, 6]);
  });
});

describe("replaceAnchor", () => {
  const base = initTrack(line, [0, 2, 4]);

  it("re-routes both legs around a middle anchor and shifts later anchors", () => {
    const at = p(1, 2);
    const t = replaceAnchor(base, 1, {
      before: [p(0, 0), p(0.5, 1), at],
      after: [at, p(1, 3), p(0.5, 3.5), p(0, 4)],
      at,
    });
    expect(t.points.map((q) => [q.lat, q.lon])).toEqual([
      [0, 0],
      [0.5, 1],
      [1, 2],
      [1, 3],
      [0.5, 3.5],
      [0, 4],
    ]);
    expect(t.anchors).toEqual([0, 2, 5]);
  });

  it("moves the first and last anchors with one leg", () => {
    const first = replaceAnchor(base, 0, { before: null, after: [p(5, 5), p(0, 1), p(0, 2)], at: p(5, 5) });
    expect(first.points[0]).toEqual(p(5, 5));
    expect(first.anchors).toEqual([0, 2, 4]);
    const last = replaceAnchor(base, 2, { before: [p(0, 2), p(0, 3), p(9, 9)], after: null, at: p(9, 9) });
    expect(last.points[last.points.length - 1]).toEqual(p(9, 9));
    expect(last.anchors).toEqual([0, 2, 4]);
  });
});

describe("removeAnchor", () => {
  const base = initTrack(line, [0, 2, 4]);

  it("joins neighbours with the bridge", () => {
    const t = removeAnchor(base, 1, [p(0, 0), p(7, 7), p(0, 4)]);
    expect(t.points).toHaveLength(3);
    expect(t.anchors).toEqual([0, 2]);
  });

  it("trims from the ends", () => {
    expect(removeAnchor(base, 0, null)).toEqual({ points: line.slice(2), anchors: [0, 2] });
    expect(removeAnchor(base, 2, null)).toEqual({ points: line.slice(0, 3), anchors: [0, 2] });
  });

  it("keeps at least two anchors", () => {
    const two = initTrack(line);
    expect(removeAnchor(two, 0, null)).toBe(two);
  });
});

describe("nearestOnLine / insertAnchor", () => {
  it("projects onto the closest segment, interpolating elevation", () => {
    const pts = [p(0, 0, 0), p(0, 2, 100)];
    const hit = nearestOnLine(pts, 0.1, 1)!;
    expect(hit.index).toBe(0);
    expect(hit.point.lon).toBeCloseTo(1, 5);
    expect(hit.point.lat).toBeCloseTo(0, 5);
    expect(hit.point.elevationM).toBeCloseTo(50, 5);
    expect(hit.distanceM).toBeCloseTo(0.1 * 111320, -1);
  });

  it("clamps to segment ends and handles short input", () => {
    expect(nearestOnLine([p(0, 0), p(0, 1)], 0, 5)!.point.lon).toBe(1);
    expect(nearestOnLine([p(0, 0)], 0, 0)).toBeNull();
  });

  it("inserts an anchor in order without changing the geometry", () => {
    const t = insertAnchor(initTrack(line, [0, 2, 4]), 2, p(0, 2.5));
    expect(t.points.map((q) => q.lon)).toEqual([0, 1, 2, 2.5, 3, 4]);
    expect(t.anchors).toEqual([0, 2, 3, 5]);
    const u = insertAnchor(initTrack(line), 0, p(0, 0.5));
    expect(u.anchors).toEqual([0, 1, 5]);
  });
});
