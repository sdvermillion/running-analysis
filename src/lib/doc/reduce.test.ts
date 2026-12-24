import { describe, expect, it } from "vitest";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import { countPoints, minimumPoints, reduceFile, reduceToCount, summarizeReduction } from "./reduce";

// A gentle curve: lat follows a sine, so there is real shape to keep. Points
// are about 11 m apart.
const wavy = (n: number, ele: (i: number) => number | null = () => null): GpxPoint[] =>
  Array.from({ length: n }, (_, i) => ({ lat: 0.0004 * Math.sin(i / 8), lon: i * 0.0001, elevationM: ele(i) }));

describe("reduceFile", () => {
  it("removes points on a straight line and keeps the ends", () => {
    const straight = Array.from({ length: 50 }, (_, i) => ({ lat: 0, lon: i * 0.0001, elevationM: null }));
    const r = reduceFile({ segments: [straight] }, 1);
    expect(r.segments[0]).toEqual([straight[0], straight[49]]);
  });

  it("keeps the shape within the tolerance", () => {
    const pts = wavy(400);
    const r = reduceFile({ segments: [pts] }, 3);
    expect(countPoints(r.segments)).toBeLessThan(pts.length / 2);
    const s = summarizeReduction([pts], r.segments);
    expect(s.maxDeviationM).toBeLessThanOrEqual(3);
  });

  it("removes more points as the tolerance grows", () => {
    const pts = wavy(400);
    const n = (tol: number) => countPoints(reduceFile({ segments: [pts] }, tol).segments);
    expect(n(0.5)).toBeGreaterThanOrEqual(n(2));
    expect(n(2)).toBeGreaterThanOrEqual(n(10));
    expect(n(10)).toBeGreaterThan(2);
  });

  it("keeps a point only the elevation needs: a hill on a straight line", () => {
    const hill = Array.from({ length: 21 }, (_, i) => ({
      lat: 0,
      lon: i * 0.0001,
      elevationM: 100 + (i === 10 ? 40 : 0),
    }));
    const r = reduceFile({ segments: [hill] }, 5);
    expect(r.segments[0].some((p) => p.elevationM === 140)).toBe(true);
    // ...but a 3 m bump is within a 5 m tolerance.
    const bump = hill.map((p, i) => ({ ...p, elevationM: 100 + (i === 10 ? 3 : 0) }));
    expect(reduceFile({ segments: [bump] }, 5).segments[0]).toHaveLength(2);
  });

  it("copes with points that have no elevation", () => {
    const pts = wavy(100, (i) => (i % 2 ? 50 : null));
    expect(() => reduceFile({ segments: [pts] }, 2)).not.toThrow();
  });

  it("keeps every anchor and remaps them", () => {
    const pts = wavy(200);
    const r = reduceFile({ segments: [pts], anchors: [0, 60, 61, 150, 199] }, 6);
    const kept = r.segments[0];
    expect(r.anchors).toHaveLength(5);
    expect(r.anchors![0]).toBe(0);
    expect(r.anchors!.at(-1)).toBe(kept.length - 1);
    expect(r.anchors!.every((a, i) => i === 0 || a > r.anchors![i - 1])).toBe(true);
    // Each anchor still points at the same place.
    [0, 60, 61, 150, 199].forEach((orig, k) => expect(kept[r.anchors![k]]).toBe(pts[orig]));
  });

  it("reduces each segment on its own and keeps both ends of each", () => {
    const a = wavy(100);
    const b = wavy(100).map((p) => ({ ...p, lat: p.lat + 1 }));
    const r = reduceFile({ segments: [a, b] }, 3);
    expect(r.segments).toHaveLength(2);
    expect(r.segments[0][0]).toBe(a[0]);
    expect(r.segments[0].at(-1)).toBe(a[99]);
    expect(r.segments[1][0]).toBe(b[0]);
    expect(r.segments[1].at(-1)).toBe(b[99]);
    expect(r.anchors).toBeUndefined();
  });

  it("does not touch the original points", () => {
    const pts = wavy(100);
    const copy = JSON.stringify(pts);
    reduceFile({ segments: [pts] }, 5);
    expect(JSON.stringify(pts)).toBe(copy);
  });

  it("leaves very short segments as they are", () => {
    const two = wavy(2);
    expect(reduceFile({ segments: [two], anchors: [0, 1] }, 5)).toEqual({ segments: [two], anchors: [0, 1] });
  });

  it("with zero tolerance removes only points exactly on the line", () => {
    const pts = wavy(60);
    expect(countPoints(reduceFile({ segments: [pts] }, 0).segments)).toBe(60);
  });
});

describe("reduceToCount", () => {
  const pts = wavy(2000);

  it("gets to the target without going far under it", () => {
    for (const target of [100, 400, 1000]) {
      const { reduced } = reduceToCount({ segments: [pts] }, target);
      const n = countPoints(reduced.segments);
      expect(n).toBeLessThanOrEqual(target);
      expect(n).toBeGreaterThan(target * 0.6);
    }
  });

  it("returns the file unchanged when it is already small enough", () => {
    const { reduced, toleranceM } = reduceToCount({ segments: [pts] }, 5000);
    expect(reduced.segments).toEqual([pts]);
    expect(toleranceM).toBe(0);
  });

  it("stops at the minimum when the target is lower than the anchors allow", () => {
    const file = { segments: [pts], anchors: [0, 500, 1000, 1999] };
    expect(minimumPoints(file)).toBe(4);
    const { reduced } = reduceToCount(file, 2);
    expect(countPoints(reduced.segments)).toBe(4);
    expect(reduced.anchors).toEqual([0, 1, 2, 3]);
  });
});

describe("summarizeReduction", () => {
  it("counts points and lengths, and reports no deviation when nothing was removed", () => {
    const pts = wavy(30);
    const s = summarizeReduction([pts], [pts]);
    expect(s).toMatchObject({ pointsBefore: 30, pointsAfter: 30, maxDeviationM: 0 });
    expect(s.lengthAfterKm).toBeCloseTo(s.lengthBeforeKm, 9);
  });

  it("reports how far the line moved and how much shorter it got", () => {
    const pts = wavy(400);
    const r = reduceFile({ segments: [pts] }, 4);
    const s = summarizeReduction([pts], r.segments);
    expect(s.pointsAfter).toBeLessThan(s.pointsBefore);
    expect(s.maxDeviationM).toBeGreaterThan(0);
    expect(s.lengthAfterKm).toBeLessThanOrEqual(s.lengthBeforeKm);
  });
});
