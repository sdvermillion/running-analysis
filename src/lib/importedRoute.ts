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

// ---- Cascade: repeating the imports until their effort fills the reference ----

export interface CascadeGhost {
  // A (possibly truncated, for the last one) copy of the source route, for drawing only.
  route: ImportedRoute;
  // Index of the real import this copies — picks its colour.
  sourceIndex: number;
  // 1 for the first repeat of the set, 2 for the next, ...
  copyIndex: number;
  // Raw-distance placement on the strip, continuing after the real imports.
  startKm: number;
  endKm: number;
  // Where this copy's effort lands on the reference route.
  refStartKm: number;
  refEndKm: number;
}

export interface Cascade {
  ghosts: CascadeGhost[];
  // How many times the set's effort fits the reference route from the layer's
  // start (the real set counts as 1), e.g. 3.4.
  sets: number;
}

const MAX_CASCADE_COPIES = 200;

// The first `fraction` (by effort) of a route, as a route of its own.
function truncateByEffort(route: ImportedRoute, fraction: number): ImportedRoute {
  if (fraction >= 1) return route;
  const cumulative = buildCumulativeCost(route.profile, route.activityType);
  const target = cumulative[cumulative.length - 1] * fraction;
  let i = 1;
  while (i < cumulative.length - 1 && cumulative[i] < target) i++;
  const span = cumulative[i] - cumulative[i - 1];
  const t = span > 0 ? (target - cumulative[i - 1]) / span : 0;
  const a = route.profile[i - 1];
  const b = route.profile[i];
  const end = {
    km: a.km + (b.km - a.km) * t,
    gradientPercent: b.gradientPercent,
    elevationM: a.elevationM + (b.elevationM - a.elevationM) * t,
  };
  return { ...route, profile: [...route.profile.slice(0, i), end] };
}

// Repeats the imports, in order, after the real ones until their effort has
// covered the whole reference route from the layer's start. The ghosts are for
// display only (no new imports are created).
export function cascadeGhosts(reference: ReferenceRoute, routes: ImportedRoute[], layerOffsetKm: number): Cascade {
  const empty: Cascade = { ghosts: [], sets: 0 };
  if (routes.length === 0) return empty;
  const setEfd = routes.reduce((t, r) => t + importedRouteEfdKm(r), 0);
  if (!(setEfd > 0)) return empty;

  const ghosts: CascadeGhost[] = [];
  let sets = 0;
  let landing = layerOffsetKm;
  let stripKm = layerOffsetKm + routes.reduce((t, r) => t + importedRouteTotalKm(r), 0);
  const eps = 1e-9;

  for (let copy = 0; copy < MAX_CASCADE_COPIES; copy++) {
    const spans = importedSequenceSpans(reference, routes, landing);
    let copyEfd = 0;
    let covered = 0;
    const pieces: { route: ImportedRoute; index: number; span: ImportedRouteSpan }[] = [];
    routes.forEach((route, i) => {
      const span = spans[i];
      const cost = importedRouteTotalCostJPerKg(route);
      const efd = importedRouteEfdKm(route);
      const startCost = costAtKm(reference, span.startKm, route.activityType);
      const endCost = costAtKm(reference, span.endKm, route.activityType);
      const fraction = span.startKm >= reference.totalKm - eps ? 0 : cost > 0 ? Math.min(1, (endCost - startCost) / cost) : 1;
      copyEfd += efd;
      covered += efd * fraction;
      if (fraction > eps) pieces.push({ route: truncateByEffort(route, fraction), index: i, span });
    });
    sets += covered / setEfd;
    const next = spans[spans.length - 1].endKm;
    if (copy > 0) {
      for (const p of pieces) {
        const len = importedRouteTotalKm(p.route);
        ghosts.push({
          route: p.route,
          sourceIndex: p.index,
          copyIndex: copy,
          startKm: stripKm,
          endKm: stripKm + len,
          refStartKm: p.span.startKm,
          refEndKm: p.span.endKm,
        });
        stripKm += len;
      }
    }
    if (next >= reference.totalKm - eps || next - landing < eps || copyEfd <= 0) break;
    landing = next;
  }
  return { ghosts, sets };
}

// ---- Efficiency search ----

export interface SetEfficiency {
  // Mapped ÷ raw distance for the whole set, null with no distance.
  efficiency: number | null;
  // Whether the set's effort ends before the reference route does.
  fits: boolean;
}

export function efficiencyOf(reference: ReferenceRoute, routes: ImportedRoute[], offsetKm: number): SetEfficiency {
  const rawKm = routes.reduce((t, r) => t + importedRouteTotalKm(r), 0);
  const landing = importedSequenceLandingKm(reference, routes, offsetKm);
  return {
    efficiency: rawKm > 0 ? (landing - offsetKm) / rawKm : null,
    fits: landing < reference.totalKm - 1e-9,
  };
}

// The start position along the reference at which the whole set, in order, is
// most (or least) efficient — considering only positions where it fits
// entirely on the reference. Null if there is none.
export function findEfficiencyOffset(
  reference: ReferenceRoute,
  routes: ImportedRoute[],
  kind: "highest" | "lowest",
): number | null {
  if (routes.length === 0) return null;
  const sign = kind === "highest" ? 1 : -1;
  const scan = (from: number, to: number, steps: number): { km: number; score: number } | null => {
    let best: { km: number; score: number } | null = null;
    for (let i = 0; i <= steps; i++) {
      const km = from + ((to - from) * i) / steps;
      const { efficiency, fits } = efficiencyOf(reference, routes, km);
      if (efficiency === null || !fits) continue;
      const score = sign * efficiency;
      if (!best || score > best.score) best = { km, score };
    }
    return best;
  };
  const coarseSteps = 600;
  const coarse = scan(0, reference.totalKm, coarseSteps);
  if (!coarse) return null;
  const step = reference.totalKm / coarseSteps;
  const fine = scan(Math.max(0, coarse.km - step), Math.min(reference.totalKm, coarse.km + step), 40);
  return (fine && fine.score >= coarse.score ? fine : coarse).km;
}

// ---- Equal-effort pseudo routes ----

// N flat routes that each take the same effort, together as much as the whole
// reference route: each is (reference effort in flat km) ÷ N long.
export function equalEffortRoutes(
  reference: ReferenceRoute,
  n: number,
  activityType: "run" | "walk",
  makeId: () => string = () => crypto.randomUUID(),
): ImportedRoute[] {
  const count = Math.max(1, Math.floor(n));
  const totalEfdKm = costAtKm(reference, reference.totalKm, activityType) / costOfTransport(activityType, 0) / 1000;
  const each = totalEfdKm / count;
  return Array.from({ length: count }, (_, i) => ({
    id: makeId(),
    name: `Equal effort ${i + 1}/${count}`,
    source: "gpx" as const,
    activityType,
    profile: [
      { km: 0, gradientPercent: 0, elevationM: 0 },
      { km: each, gradientPercent: 0, elevationM: 0 },
    ],
    hasElevation: false,
  }));
}

// ---- Splitting the reference at the imports ----

// The distinct places strictly inside the reference where imports start or end.
export function splitPoints(spans: ImportedRouteSpan[], totalKm: number): number[] {
  const tol = 1e-3;
  const kms = spans.flatMap((s) => [s.startKm, s.endKm]).filter((km) => km > tol && km < totalKm - tol);
  const sorted = [...kms].sort((a, b) => a - b);
  return sorted.filter((km, i) => i === 0 || km - sorted[i - 1] > tol);
}
