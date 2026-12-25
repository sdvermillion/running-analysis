import { describe, expect, it } from "vitest";
import {
  cascadeGhosts,
  efficiencyOf,
  equalEffortRoutes,
  findEfficiencyOffset,
  splitPoints,
  importedRouteEfdKm,
  importedRouteTotalKm,
  importedRouteTotalCostJPerKg,
  placeImportedRoutes,
  importedSequenceLandingKm,
  importedSequenceSpans,
  moveImportedRoute,
  moveImportedRouteTo,
  renameImportedRoute,
  type ImportedRoute,
} from "./importedRoute";
import { makeReferenceRoute, rollingProfile } from "./testRoutes";
import type { RouteGradientPoint } from "@/lib/routeProfile";

function makeRoute(profile: RouteGradientPoint[], overrides: Partial<ImportedRoute> = {}): ImportedRoute {
  return {
    id: "test",
    name: "Test route",
    source: "gpx",
    activityType: "run",
    profile,
    hasElevation: true,
    ...overrides,
  };
}

const reference = makeReferenceRoute(rollingProfile());

const flat10km: RouteGradientPoint[] = [
  { km: 0, gradientPercent: 0, elevationM: 0 },
  { km: 10, gradientPercent: 0, elevationM: 0 },
];

const uphill10km: RouteGradientPoint[] = [
  { km: 0, gradientPercent: 0, elevationM: 0 },
  { km: 10, gradientPercent: 15, elevationM: 1500 },
];

describe("importedRouteEfdKm", () => {
  it("is approximately the raw distance for a flat profile", () => {
    expect(importedRouteEfdKm(makeRoute(flat10km))).toBeCloseTo(10, 6);
  });

  it("exceeds the raw distance for an uphill profile", () => {
    expect(importedRouteEfdKm(makeRoute(uphill10km))).toBeGreaterThan(10);
  });
});

describe("importedRouteTotalKm", () => {
  it("is the profile's last km value", () => {
    expect(importedRouteTotalKm(makeRoute(flat10km))).toBe(10);
  });
});

describe("placeImportedRoutes", () => {
  it("lays routes end-to-end starting at the layer offset", () => {
    const a = makeRoute(flat10km, { id: "a" });
    const b = makeRoute(uphill10km, { id: "b" });
    const placed = placeImportedRoutes([a, b], 20);
    expect(placed).toEqual([
      { route: a, startKm: 20, endKm: 30 },
      { route: b, startKm: 30, endKm: 40 },
    ]);
  });

  it("reflects array order — reordering is just reordering the input array", () => {
    const a = makeRoute(flat10km, { id: "a" });
    const b = makeRoute(uphill10km, { id: "b" });
    const placed = placeImportedRoutes([b, a], 0);
    expect(placed[0].route.id).toBe("b");
    expect(placed[1].route.id).toBe("a");
    expect(placed[1].startKm).toBe(10);
  });

  it("returns an empty array for no routes", () => {
    expect(placeImportedRoutes([], 5)).toEqual([]);
  });
});

describe("importedSequenceLandingKm", () => {
  it("increases with layerOffsetKm", () => {
    const a = importedSequenceLandingKm(reference, [makeRoute(flat10km)], 0);
    const b = importedSequenceLandingKm(reference, [makeRoute(flat10km)], 20);
    expect(b).toBeGreaterThan(a);
  });

  it("increases with the sequence's own cost (uphill lands further than flat)", () => {
    const flatLanding = importedSequenceLandingKm(reference, [makeRoute(flat10km)], 0);
    const uphillLanding = importedSequenceLandingKm(reference, [makeRoute(uphill10km)], 0);
    expect(uphillLanding).toBeGreaterThan(flatLanding);
  });

  it("folds multiple routes in order, each priced by its own activity type", () => {
    const run = importedSequenceLandingKm(reference, [makeRoute(uphill10km, { activityType: "run" })], 0);
    const walk = importedSequenceLandingKm(reference, [makeRoute(uphill10km, { activityType: "walk" })], 0);
    const mixed = importedSequenceLandingKm(reference, 
      [makeRoute(uphill10km, { activityType: "run" }), makeRoute(uphill10km, { activityType: "walk" })],
      0,
    );
    // The mixed two-leg sequence should land further than either single leg
    // alone, since it accumulates both legs' cost in order.
    expect(mixed).toBeGreaterThan(run);
    expect(mixed).toBeGreaterThan(walk);
  });

  it("returns the layer offset unchanged for an empty sequence", () => {
    expect(importedSequenceLandingKm(reference, [], 42)).toBe(42);
  });

  it("clamps at the reference route's total distance for a very large cost", () => {
    const profile: RouteGradientPoint[] = [{ km: 0, gradientPercent: 0, elevationM: 0 }];
    for (let i = 1; i <= 500; i++) {
      profile.push({ km: i, gradientPercent: 45, elevationM: i * 450 });
    }
    const landing = importedSequenceLandingKm(reference, [makeRoute(profile)], 0);
    expect(landing).toBeCloseTo(reference.totalKm, 6);
  });
});

describe("renameImportedRoute", () => {
  const a = makeRoute([], { id: "a", name: "Morning run" });
  const b = makeRoute([], { id: "b", name: "Hike" });

  it("renames one route and trims the name, leaving the others and the order alone", () => {
    const next = renameImportedRoute([a, b], "b", "  Hut approach ");
    expect(next.map((r) => r.name)).toEqual(["Morning run", "Hut approach"]);
    expect(next[0]).toBe(a);
  });

  it("returns the same array for a blank, unchanged or unknown-id rename", () => {
    const routes = [a, b];
    expect(renameImportedRoute(routes, "a", "   ")).toBe(routes);
    expect(renameImportedRoute(routes, "a", "Morning run")).toBe(routes);
    expect(renameImportedRoute(routes, "zzz", "Whatever")).toBe(routes);
  });
});

describe("moveImportedRouteTo", () => {
  const a = makeRoute(flat10km, { id: "a" });
  const b = makeRoute(uphill10km, { id: "b" });
  const c = makeRoute(flat10km, { id: "c" });

  it("moves a route later, shifting the ones in between earlier", () => {
    expect(moveImportedRouteTo([a, b, c], "a", 2).map((r) => r.id)).toEqual(["b", "c", "a"]);
  });

  it("moves a route earlier, shifting the ones in between later", () => {
    expect(moveImportedRouteTo([a, b, c], "c", 0).map((r) => r.id)).toEqual(["c", "a", "b"]);
  });

  it("clamps the target to the ends of the sequence", () => {
    expect(moveImportedRouteTo([a, b, c], "b", 99).map((r) => r.id)).toEqual(["a", "c", "b"]);
    expect(moveImportedRouteTo([a, b, c], "b", -5).map((r) => r.id)).toEqual(["b", "a", "c"]);
  });

  it("returns the same array when nothing changes or the id is unknown", () => {
    const routes = [a, b, c];
    expect(moveImportedRouteTo(routes, "b", 1)).toBe(routes);
    expect(moveImportedRouteTo(routes, "nope", 0)).toBe(routes);
  });
});

describe("importedSequenceSpans", () => {
  it("returns no spans for an empty sequence", () => {
    expect(importedSequenceSpans(reference, [], 5)).toEqual([]);
  });

  it("starts the first span at the layer offset", () => {
    const [span] = importedSequenceSpans(reference, [makeRoute(flat10km, { id: "a" })], 20);
    expect(span.id).toBe("a");
    expect(span.startKm).toBe(20);
    expect(span.endKm).toBeGreaterThan(20);
  });

  it("makes spans contiguous, in array order, ending at the landing km", () => {
    const routes = [
      makeRoute(uphill10km, { id: "a" }),
      makeRoute(flat10km, { id: "b", activityType: "walk" }),
      makeRoute(uphill10km, { id: "c" }),
    ];
    const spans = importedSequenceSpans(reference, routes, 15);
    expect(spans.map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(spans[0].startKm).toBe(15);
    expect(spans[1].startKm).toBe(spans[0].endKm);
    expect(spans[2].startKm).toBe(spans[1].endKm);
    expect(spans[2].endKm).toBe(importedSequenceLandingKm(reference, routes, 15));
  });

  it("moves the whole highlight when the layer offset changes", () => {
    const routes = [makeRoute(flat10km)];
    const early = importedSequenceSpans(reference, routes, 0)[0];
    const later = importedSequenceSpans(reference, routes, 30)[0];
    expect(later.startKm).toBe(30);
    expect(later.startKm).toBeGreaterThan(early.startKm);
  });
});

describe("moveImportedRoute", () => {
  it("swaps a route with its later neighbor", () => {
    const a = makeRoute(flat10km, { id: "a" });
    const b = makeRoute(uphill10km, { id: "b" });
    const c = makeRoute(flat10km, { id: "c" });
    const next = moveImportedRoute([a, b, c], "a", 1);
    expect(next.map((r) => r.id)).toEqual(["b", "a", "c"]);
  });

  it("swaps a route with its earlier neighbor", () => {
    const a = makeRoute(flat10km, { id: "a" });
    const b = makeRoute(uphill10km, { id: "b" });
    const next = moveImportedRoute([a, b], "b", -1);
    expect(next.map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("is a no-op at either end of the sequence", () => {
    const a = makeRoute(flat10km, { id: "a" });
    const b = makeRoute(uphill10km, { id: "b" });
    expect(moveImportedRoute([a, b], "a", -1)).toEqual([a, b]);
    expect(moveImportedRoute([a, b], "b", 1)).toEqual([a, b]);
  });
});

describe("cascadeGhosts", () => {
  it("repeats the set until its effort fills the reference", () => {
    const routes = [makeRoute(flat10km, { id: "a" })];
    const { ghosts, sets } = cascadeGhosts(reference, routes, 0);
    expect(sets).toBeGreaterThan(5);
    expect(ghosts.length).toBeGreaterThan(4);
    expect(ghosts.every((g) => g.sourceIndex === 0)).toBe(true);
    // Ghosts continue after the real route on the strip.
    expect(ghosts[0].startKm).toBeCloseTo(10);
    expect(ghosts[1].startKm).toBeCloseTo(ghosts[0].endKm);
  });

  it("counts sets by effort", () => {
    const route = makeRoute(flat10km);
    const { sets } = cascadeGhosts(reference, [route], 0);
    expect(sets).toBeCloseTo(reference.cost.run[reference.cost.run.length - 1] / importedRouteTotalCostJPerKg(route), 3);
  });

  it("is empty with nothing imported", () => {
    expect(cascadeGhosts(reference, [], 0)).toEqual({ ghosts: [], sets: 0 });
  });
});

describe("findEfficiencyOffset", () => {
  const routes = [makeRoute(flat10km)];
  it("finds a position at least as good as any sampled one, that fits", () => {
    const hi = findEfficiencyOffset(reference, routes, "highest")!;
    const lo = findEfficiencyOffset(reference, routes, "lowest")!;
    const eff = (km: number) => efficiencyOf(reference, routes, km).efficiency!;
    expect(efficiencyOf(reference, routes, hi).fits).toBe(true);
    expect(efficiencyOf(reference, routes, lo).fits).toBe(true);
    expect(eff(hi)).toBeGreaterThanOrEqual(eff(lo));
    for (let km = 0; km <= 90; km += 7) {
      if (!efficiencyOf(reference, routes, km).fits) continue;
      expect(eff(hi)).toBeGreaterThanOrEqual(eff(km) - 1e-6);
      expect(eff(lo)).toBeLessThanOrEqual(eff(km) + 1e-6);
    }
  });
  it("returns null when it never fits", () => {
    const huge = makeRoute([
      { km: 0, gradientPercent: 0, elevationM: 0 },
      { km: 500, gradientPercent: 0, elevationM: 0 },
    ]);
    expect(findEfficiencyOffset(reference, [huge], "highest")).toBeNull();
  });
});

describe("equalEffortRoutes", () => {
  it("makes N flat routes that tile the reference by effort", () => {
    let n = 0;
    const eq = equalEffortRoutes(reference, 5, "run", () => `id${n++}`);
    expect(eq).toHaveLength(5);
    expect(new Set(eq.map((r) => importedRouteTotalKm(r))).size).toBe(1);
    const spans = importedSequenceSpans(reference, eq, 0);
    expect(spans[0].startKm).toBe(0);
    expect(spans[4].endKm).toBeCloseTo(reference.totalKm, 3);
    for (let i = 1; i < 5; i++) expect(spans[i].startKm).toBeCloseTo(spans[i - 1].endKm, 6);
  });
});

describe("splitPoints", () => {
  it("returns distinct interior boundaries", () => {
    const spans = [
      { id: "a", startKm: 0, endKm: 10 },
      { id: "b", startKm: 10, endKm: 100 },
    ];
    expect(splitPoints(spans, 100)).toEqual([10]);
  });
});
