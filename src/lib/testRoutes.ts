import { buildCumulativeCost } from "@/lib/costCurve";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import type { RouteGradientPoint } from "@/lib/routeProfile";

// A ReferenceRoute for tests, built straight from a gradient profile. The
// geometry runs due north along a meridian, one point per profile sample.
const KM_PER_DEGREE_LAT = 111.19;

export function makeReferenceRoute(profile: RouteGradientPoint[]): ReferenceRoute {
  return {
    id: "test-reference",
    name: "Test reference",
    points: profile.map((p): [number, number] => [40 + p.km / KM_PER_DEGREE_LAT, 10]),
    cumulativeKm: profile.map((p) => p.km),
    profile,
    profileKm: profile.map((p) => p.km),
    hasElevation: true,
    totalKm: profile[profile.length - 1].km,
    cost: { run: buildCumulativeCost(profile, "run"), walk: buildCumulativeCost(profile, "walk") },
  };
}

// 100 km, alternating gentle climbs and descents.
export function rollingProfile(): RouteGradientPoint[] {
  const out: RouteGradientPoint[] = [{ km: 0, gradientPercent: 0, elevationM: 0 }];
  let ele = 0;
  for (let km = 1; km <= 100; km++) {
    const gradientPercent = Math.floor((km - 1) / 10) % 2 === 0 ? 4 : -3;
    ele += gradientPercent * 10;
    out.push({ km, gradientPercent, elevationM: ele });
  }
  return out;
}
