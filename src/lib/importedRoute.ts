import { costOfTransport } from "./minetti";
import { buildCumulativeCost } from "./costCurve";
import { costAtKm, kmAtCost } from "@/lib/routeCost";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import type { RouteGradientPoint } from "@/lib/routeProfile";

// A user-supplied activity's own elevation/grade shape (a GPX upload), kept entirely client-side for the session. It's never
// map-matched onto the reference route's geometry — profile.km is the
// import's own 0-based distance axis. Multiple imports sit end-to-end as
// clips on one "layer" track (see placeImportedRoutes) — a route's position
// on the reference axis is derived from the layer's own starting offset plus
// the lengths of the routes before it, not stored on the route itself, so
// reordering is just reordering the array.
export interface ImportedRoute {
  id: string;
  name: string;
  source: "gpx";
  // This route's own activity type — independent of whatever run/walk toggle
  // the viewer has picked for browsing the reference route (see RouteTool).
  activityType: "run" | "walk";
  profile: RouteGradientPoint[];
  // false when no elevation was available at all (see src/lib/gpx/buildProfile.ts
  // and src/lib/strava/importedRouteStreams.ts) — profile is a flat 0%-grade
  // fallback in that case, and the UI should say so.
  hasElevation: boolean;
}

export function importedRouteTotalKm(route: ImportedRoute): number {
  return route.profile[route.profile.length - 1]?.km ?? 0;
}

export function importedRouteTotalCostJPerKg(route: ImportedRoute): number {
  const cumulative = buildCumulativeCost(route.profile, route.activityType);
  return cumulative[cumulative.length - 1];
}

// The import's own effort, expressed as flat-ground-equivalent km — same
// formula as effectiveFlatDistanceKm in routeCost.ts, just computed from the
// import's own profile instead of a [startKm, endKm] slice of the reference.
export function importedRouteEfdKm(route: ImportedRoute): number {
  const flatCostPerMeter = costOfTransport(route.activityType, 0);
  return importedRouteTotalCostJPerKg(route) / flatCostPerMeter / 1000;
}

export interface PlacedImportedRoute {
  route: ImportedRoute;
  startKm: number;
  endKm: number;
}

// Lays imported routes end-to-end (like clips on an editing timeline track),
// starting at layerOffsetKm on the reference route's km axis. Purely a
// visual/positional concern — this is NOT cost-adjusted, so it's independent
// of importedSequenceLandingKm below.
export function placeImportedRoutes(routes: ImportedRoute[], layerOffsetKm: number): PlacedImportedRoute[] {
  let cursor = layerOffsetKm;
  return routes.map((route) => {
    const startKm = cursor;
    const endKm = startKm + importedRouteTotalKm(route);
    cursor = endKm;
    return { route, startKm, endKm };
  });
}

// Swaps a route with its neighbor toward `direction` — the whole reorder
// mechanism, since placeImportedRoutes derives positions purely from array
// order. A no-op (returns the same array) at either end of the sequence.
export function moveImportedRoute(routes: ImportedRoute[], id: string, direction: -1 | 1): ImportedRoute[] {
  const index = routes.findIndex((r) => r.id === id);
  const targetIndex = index + direction;
  if (index === -1 || targetIndex < 0 || targetIndex >= routes.length) return routes;
  const next = routes.slice();
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
  return next;
}

// Moves a route to `targetIndex` (clamped to the sequence), shifting the ones
// in between — what dragging a row in the import list does. Returns the same
// array when nothing would change, so a drag hovering over its own row doesn't
// trigger a re-render.
export function moveImportedRouteTo(routes: ImportedRoute[], id: string, targetIndex: number): ImportedRoute[] {
  const index = routes.findIndex((r) => r.id === id);
  const target = Math.max(0, Math.min(routes.length - 1, targetIndex));
  if (index === -1 || index === target) return routes;
  const next = routes.slice();
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

// Renames a route. Blank or unchanged names return the same array (no
// re-render, nothing to undo), mirroring how file renames are handled.
export function renameImportedRoute(routes: ImportedRoute[], id: string, name: string): ImportedRoute[] {
  const trimmed = name.trim();
  if (!trimmed || !routes.some((r) => r.id === id && r.name !== trimmed)) return routes;
  return routes.map((r) => (r.id === id ? { ...r, name: trimmed } : r));
}

export interface ImportedRouteSpan {
  id: string;
  startKm: number;
  endKm: number;
}

// The stretch of the reference route each import's effort would cover if
// credited in order, starting at layerOffsetKm: each import's total Minetti
// cost is folded onto the reference route's cost curve, so climbing-heavy
// efforts cover more of a flat reference and vice versa. Each route is priced
// with its own activityType, so a run followed by a walk prices each leg
// correctly rather than forcing one curve on the whole thing. Spans are
// contiguous: each one starts where the previous ended.
export function importedSequenceSpans(
  reference: ReferenceRoute,
  routes: ImportedRoute[],
  layerOffsetKm: number,
): ImportedRouteSpan[] {
  let km = layerOffsetKm;
  return routes.map((route) => {
    const startKm = km;
    const startCost = costAtKm(reference, startKm, route.activityType);
    km = kmAtCost(reference, startCost + importedRouteTotalCostJPerKg(route), route.activityType);
    return { id: route.id, startKm, endKm: km };
  });
}

// Where the whole sequence would land on the reference route (the last span's
// end, or layerOffsetKm when there's nothing imported).
export function importedSequenceLandingKm(
  reference: ReferenceRoute,
  routes: ImportedRoute[],
  layerOffsetKm: number,
): number {
  const spans = importedSequenceSpans(reference, routes, layerOffsetKm);
  return spans.length > 0 ? spans[spans.length - 1].endKm : layerOffsetKm;
}
