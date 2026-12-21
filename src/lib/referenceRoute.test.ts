// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseGpx } from "./gpx/parseGpx";
import { buildReferenceRoute } from "./referenceRoute";
import { pointsInRange, positionAtKm } from "./routeGeometry";
import { computeSegmentStats } from "./routeSegmentStats";

// A 5 km northbound climb: one point per ~111 m, 10 m of ascent per point, with
// a stationary duplicate ping in the middle.
function gpx(): string {
  const pts: string[] = [];
  for (let i = 0; i <= 45; i++) {
    pts.push(`<trkpt lat="${40 + i * 0.001}" lon="10"><ele>${100 + i * 10}</ele></trkpt>`);
    if (i === 20) pts.push(`<trkpt lat="${40 + i * 0.001}" lon="10"><ele>${100 + i * 10}</ele></trkpt>`);
  }
  return `<gpx><trk><trkseg>${pts.join("")}</trkseg></trk></gpx>`;
}

describe("buildReferenceRoute", () => {
  const route = buildReferenceRoute("climb", parseGpx(gpx()));

  it("keeps geometry and profile on one km axis, dropping the stationary ping", () => {
    expect(route.points).toHaveLength(46);
    expect(route.cumulativeKm).toHaveLength(46);
    expect(route.totalKm).toBeCloseTo(route.cumulativeKm[45], 6);
    expect(route.hasElevation).toBe(true);
  });

  it("resolves positions along the route", () => {
    expect(positionAtKm(route, 0).lat).toBeCloseTo(40, 6);
    expect(positionAtKm(route, route.totalKm).lat).toBeCloseTo(40.045, 6);
    expect(positionAtKm(route, route.totalKm / 2).lat).toBeCloseTo(40.0225, 3);
  });

  it("returns a range's exact boundaries plus the interior points", () => {
    const pts = pointsInRange(route, 1, 2);
    expect(pts.length).toBeGreaterThan(2);
    expect(pts[0][0]).toBeCloseTo(positionAtKm(route, 1).lat, 8);
    expect(pts[pts.length - 1][0]).toBeCloseTo(positionAtKm(route, 2).lat, 8);
  });

  it("computes climb stats for a section, in either order", () => {
    const stats = computeSegmentStats(route, 1, 3, "run");
    expect(stats.rawDistanceKm).toBeCloseTo(2, 6);
    expect(stats.netElevationChangeM).toBeGreaterThan(0);
    expect(stats.avgGradePercent).toBeGreaterThan(5);
    expect(stats.effectiveFlatDistanceKm).toBeGreaterThan(stats.rawDistanceKm);
    expect(computeSegmentStats(route, 3, 1, "run").rawDistanceKm).toBeCloseTo(2, 6);
  });
});
