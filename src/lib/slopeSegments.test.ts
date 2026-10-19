import { describe, expect, it } from "vitest";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { slopeBucket, slopeSegments, SLOPE_BUCKETS } from "./slopeSegments";

function route(grades: number[], hasElevation = true): ReferenceRoute {
  // One point per 0.1 km; profile has one sample per point (grade of the stretch ending there).
  const n = grades.length + 1;
  const cumulativeKm = Array.from({ length: n }, (_, i) => i * 0.1);
  return {
    id: "r",
    name: "r",
    points: cumulativeKm.map((_, i): [number, number] => [0, i * 0.001]),
    cumulativeKm,
    profile: cumulativeKm.map((km, i) => ({ km, gradientPercent: grades[Math.max(0, i - 1)], elevationM: 0 })),
    profileKm: cumulativeKm,
    hasElevation,
    totalKm: cumulativeKm[n - 1],
    cost: { run: [], walk: [] },
  };
}

describe("slopeBucket", () => {
  it("buckets by upper bound", () => {
    expect(slopeBucket(-20)).toBe(0);
    expect(slopeBucket(0)).toBe(3);
    expect(slopeBucket(1.5)).toBe(4);
    expect(slopeBucket(30)).toBe(SLOPE_BUCKETS.length - 1);
  });
});

describe("slopeSegments", () => {
  it("groups consecutive same-bucket stretches and keeps the line continuous", () => {
    const segs = slopeSegments(route([0, 0, 10, 10, 10]));
    expect(segs.map((s) => s.color)).toEqual([SLOPE_BUCKETS[3].color, SLOPE_BUCKETS[6].color]);
    expect(segs[0].coordinates).toHaveLength(3);
    expect(segs[1].coordinates).toHaveLength(4);
    expect(segs[1].coordinates[0]).toEqual(segs[0].coordinates[2]);
  });

  it("is one flat run without elevation", () => {
    const segs = slopeSegments(route([20, 20], false));
    expect(segs).toHaveLength(1);
    expect(segs[0].color).toBe(SLOPE_BUCKETS[3].color);
  });
});
