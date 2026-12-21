import { describe, expect, it } from "vitest";
import {
  importedRouteEfdKm,
  importedRouteTotalKm,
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
