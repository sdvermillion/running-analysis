import { effectiveFlatDistanceKm } from "@/lib/routeCost";
import { indexAtKm } from "@/lib/routeProfile";
import type { ReferenceRoute } from "@/lib/referenceRoute";

export interface SegmentStats {
  startKm: number;
  endKm: number;
  rawDistanceKm: number;
  startElevationM: number;
  endElevationM: number;
  netElevationChangeM: number;
  totalGainM: number;
  totalLossM: number;
  avgGradePercent: number;
  /** Signed — a steep descent reports as a large negative value. */
  maxGradePercent: number;
  effectiveFlatDistanceKm: number;
  activityType: "run" | "walk";
}

export function elevationAtKm(route: ReferenceRoute, km: number): number {
  const { profile } = route;
  const lo = indexAtKm(route.profileKm, km);
  if (lo >= profile.length - 1) return profile[profile.length - 1].elevationM;
  const a = profile[lo];
  const b = profile[lo + 1];
  const segLen = b.km - a.km;
  const t = segLen === 0 ? 0 : (km - a.km) / segLen;
  return a.elevationM + (b.elevationM - a.elevationM) * t;
}

// Segment stats between startKm and endKm (either order) from the route's
// full-resolution profile. Elevation at the two boundaries is interpolated;
// gain/loss/max-grade are summed over the samples strictly between them (the
// sub-sample partial segments right at each boundary are not folded in).
export function computeSegmentStats(
  route: ReferenceRoute,
  startKm: number,
  endKm: number,
  activityType: "run" | "walk",
): SegmentStats {
  const { profile, totalKm } = route;
  const start = Math.max(0, Math.min(startKm, endKm, totalKm));
  const end = Math.max(0, Math.min(Math.max(startKm, endKm), totalKm));

  const startElevationM = elevationAtKm(route, start);
  const endElevationM = elevationAtKm(route, end);
  const rawDistanceKm = end - start;

  let totalGainM = 0;
  let totalLossM = 0;
  let maxGradePercent = 0;
  const startIndex = indexAtKm(route.profileKm, start);
  const endIndex = indexAtKm(route.profileKm, end);
  for (let i = startIndex + 1; i <= endIndex; i++) {
    const delta = profile[i].elevationM - profile[i - 1].elevationM;
    if (delta > 0) totalGainM += delta;
    else totalLossM += -delta;

    const gradient = profile[i].gradientPercent;
    if (Math.abs(gradient) > Math.abs(maxGradePercent)) maxGradePercent = gradient;
  }

  const netElevationChangeM = endElevationM - startElevationM;
  const avgGradePercent = rawDistanceKm === 0 ? 0 : (netElevationChangeM / (rawDistanceKm * 1000)) * 100;

  return {
    startKm: start,
    endKm: end,
    rawDistanceKm,
    startElevationM,
    endElevationM,
    netElevationChangeM,
    totalGainM,
    totalLossM,
    avgGradePercent,
    maxGradePercent,
    effectiveFlatDistanceKm: effectiveFlatDistanceKm(route, start, end, activityType),
    activityType,
  };
}
