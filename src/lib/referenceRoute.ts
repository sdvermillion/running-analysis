import { buildCumulativeCost } from "@/lib/costCurve";
import { buildCumulativeTrack, buildGradientProfile } from "@/lib/gpx/buildProfile";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import type { RouteGradientPoint } from "@/lib/routeProfile";

// The route everything else is measured against: its geometry (for the map),
// its elevation/grade profile (for the chart and stats) and its cumulative
// Minetti cost curves (to convert effort to distance along it). Built at
// runtime from an uploaded GPX — the standalone tool has no baked-in route.
//
// points/cumulativeKm and profile share one km axis: both come from the same
// stationary-ping-dropping haversine walk in buildCumulativeTrack.
export interface ReferenceRoute {
  id: string;
  name: string;
  // [lat, lon] per kept track point.
  points: [number, number][];
  cumulativeKm: number[];
  profile: RouteGradientPoint[];
  // profile's km column, for binary searches.
  profileKm: number[];
  hasElevation: boolean;
  totalKm: number;
  cost: { run: number[]; walk: number[] };
}

export function buildReferenceRoute(name: string, gpxPoints: GpxPoint[]): ReferenceRoute {
  const track = buildCumulativeTrack(gpxPoints);
  const { profile, hasElevation } = buildGradientProfile(gpxPoints);
  return {
    id: crypto.randomUUID(),
    name,
    points: track.kept.map((p): [number, number] => [p.lat, p.lon]),
    cumulativeKm: track.cumKm,
    profile,
    profileKm: profile.map((p) => p.km),
    hasElevation,
    totalKm: profile[profile.length - 1].km,
    cost: {
      run: buildCumulativeCost(profile, "run"),
      walk: buildCumulativeCost(profile, "walk"),
    },
  };
}
