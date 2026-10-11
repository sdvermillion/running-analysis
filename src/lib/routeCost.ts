import { costOfTransport } from "@/lib/minetti";
import { indexAtKm } from "@/lib/routeProfile";
import type { ReferenceRoute } from "@/lib/referenceRoute";

type ActivityType = "run" | "walk";

// Cumulative Minetti cost (J/kg) at a km along the route, linearly interpolated
// between profile samples.
export function costAtKm(route: ReferenceRoute, km: number, activityType: ActivityType): number {
  const { profile } = route;
  const cumulative = route.cost[activityType];
  const clamped = Math.max(0, Math.min(km, route.totalKm));
  const lo = indexAtKm(route.profileKm, clamped);
  if (lo >= profile.length - 1) return cumulative[cumulative.length - 1];

  const segLen = profile[lo + 1].km - profile[lo].km;
  const t = segLen === 0 ? 0 : (clamped - profile[lo].km) / segLen;
  return cumulative[lo] + (cumulative[lo + 1] - cumulative[lo]) * t;
}

// Inverse of costAtKm: how far along the route a cumulative cost carries you.
export function kmAtCost(route: ReferenceRoute, cost: number, activityType: ActivityType): number {
  const { profile } = route;
  const cumulative = route.cost[activityType];
  const clamped = Math.max(0, Math.min(cost, cumulative[cumulative.length - 1]));
  const lo = indexAtKm(cumulative, clamped);
  if (lo >= profile.length - 1) return route.totalKm;

  const costLen = cumulative[lo + 1] - cumulative[lo];
  const t = costLen === 0 ? 0 : (clamped - cumulative[lo]) / costLen;
  return profile[lo].km + (profile[lo + 1].km - profile[lo].km) * t;
}

// Flat-ground-equivalent distance of a [startKm, endKm] stretch: its Minetti
// cost over the flat (0% grade) cost per meter. Climbs count for more than
// their raw distance, descents for less.
export function effectiveFlatDistanceKm(
  route: ReferenceRoute,
  startKm: number,
  endKm: number,
  activityType: ActivityType,
): number {
  const delta = Math.abs(costAtKm(route, endKm, activityType) - costAtKm(route, startKm, activityType));
  return delta / costOfTransport(activityType, 0) / 1000;
}
