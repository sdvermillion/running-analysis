import type { ReferenceRoute } from "@/lib/referenceRoute";
import { indexAtKm } from "@/lib/routeProfile";

// Upper bound (exclusive) of each grade bucket in %, and its color. Downhill
// in blues, flat green, uphill yellow to red.
export const SLOPE_BUCKETS: { below: number; color: string; label: string }[] = [
  { below: -8, color: "#1d4ed8", label: "below -8%" },
  { below: -4, color: "#38bdf8", label: "-8 to -4%" },
  { below: -1.5, color: "#99f6e4", label: "-4 to -1.5%" },
  { below: 1.5, color: "#22c55e", label: "flat" },
  { below: 4, color: "#facc15", label: "1.5 to 4%" },
  { below: 8, color: "#f97316", label: "4 to 8%" },
  { below: Infinity, color: "#dc2626", label: "above 8%" },
];

export function slopeBucket(gradientPercent: number): number {
  return SLOPE_BUCKETS.findIndex((b) => gradientPercent < b.below);
}

export interface SlopeSegment {
  color: string;
  // [lon, lat] pairs.
  coordinates: [number, number][];
}

// The route as runs of consecutive points sharing a grade bucket, each run one
// line in that bucket's color (runs share their boundary point so the line
// stays continuous). Without elevation the whole route is one flat run.
export function slopeSegments(route: ReferenceRoute): SlopeSegment[] {
  const { points, cumulativeKm, profile, profileKm } = route;
  if (points.length < 2) return [];
  const bucketOf = (i: number) => {
    if (!route.hasElevation || profile.length === 0) return slopeBucket(0);
    const mid = (cumulativeKm[i] + cumulativeKm[i + 1]) / 2;
    // profile[j] is the grade of the stretch ending at profileKm[j].
    const j = Math.min(profile.length - 1, indexAtKm(profileKm, mid) + 1);
    return slopeBucket(profile[j].gradientPercent);
  };

  const out: SlopeSegment[] = [];
  let current: SlopeSegment | null = null;
  let currentBucket = -1;
  for (let i = 0; i < points.length - 1; i++) {
    const bucket = bucketOf(i);
    const [lat, lon] = points[i];
    if (!current || bucket !== currentBucket) {
      current = { color: SLOPE_BUCKETS[bucket].color, coordinates: [[lon, lat]] };
      currentBucket = bucket;
      out.push(current);
    }
    const [nlat, nlon] = points[i + 1];
    current.coordinates.push([nlon, nlat]);
  }
  return out;
}
