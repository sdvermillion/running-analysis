import { describe, expect, it } from "vitest";
import { buildCumulativeCost } from "./costCurve";
import { costOfTransport } from "./minetti";
import { costAtKm, effectiveFlatDistanceKm } from "./routeCost";
import { makeReferenceRoute, rollingProfile } from "./testRoutes";
import type { RouteGradientPoint } from "@/lib/routeProfile";

describe("buildCumulativeCost", () => {
  const flat: RouteGradientPoint[] = [
    { km: 0, gradientPercent: 0, elevationM: 0 },
    { km: 1, gradientPercent: 0, elevationM: 0 },
    { km: 2, gradientPercent: 0, elevationM: 0 },
  ];

  it("starts at zero", () => {
    expect(buildCumulativeCost(flat, "run")[0]).toBe(0);
  });

  it("matches a hand-computed cost for a flat two-segment profile", () => {
    const cumulative = buildCumulativeCost(flat, "walk");
    const perMeter = costOfTransport("walk", 0);
    expect(cumulative[1]).toBeCloseTo(perMeter * 1000, 6);
    expect(cumulative[2]).toBeCloseTo(perMeter * 2000, 6);
  });

  it("prices run and walk differently on a climb", () => {
    const climb: RouteGradientPoint[] = [
      { km: 0, gradientPercent: 0, elevationM: 0 },
      { km: 1, gradientPercent: 10, elevationM: 100 },
    ];
    const run = buildCumulativeCost(climb, "run")[1];
    const walk = buildCumulativeCost(climb, "walk")[1];
    expect(run).not.toBeCloseTo(walk, 6);
    expect(run).toBeCloseTo(costOfTransport("run", 0.1) * 1000, 6);
  });

  it("skips zero-length segments without adding cost", () => {
    const withDuplicate: RouteGradientPoint[] = [
      { km: 0, gradientPercent: 0, elevationM: 0 },
      { km: 0, gradientPercent: 50, elevationM: 100 },
      { km: 1, gradientPercent: 0, elevationM: 0 },
    ];
    const cumulative = buildCumulativeCost(withDuplicate, "run");
    expect(cumulative[1]).toBe(0);
  });
});

describe("routeCost", () => {
  const route = makeReferenceRoute(rollingProfile());

  it("costAtKm is zero at the start and increases with distance", () => {
    expect(costAtKm(route, 0, "run")).toBe(0);
    expect(costAtKm(route, route.totalKm / 2, "run")).toBeGreaterThan(0);
    expect(costAtKm(route, route.totalKm, "run")).toBeGreaterThan(costAtKm(route, route.totalKm / 2, "run"));
  });

  it("effectiveFlatDistanceKm is positive for a real segment", () => {
    expect(effectiveFlatDistanceKm(route, 0, route.totalKm / 10, "walk")).toBeGreaterThan(0);
  });
});
