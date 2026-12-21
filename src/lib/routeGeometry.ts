import { indexAtKm } from "@/lib/routeProfile";
import type { ReferenceRoute } from "@/lib/referenceRoute";

function interpolate(route: ReferenceRoute, km: number): [number, number] {
  const { points, cumulativeKm } = route;
  const lo = indexAtKm(cumulativeKm, km);
  if (lo >= points.length - 1) return points[points.length - 1];

  const segStart = cumulativeKm[lo];
  const segLen = cumulativeKm[lo + 1] - segStart;
  const t = segLen === 0 ? 0 : (km - segStart) / segLen;
  const [lat1, lon1] = points[lo];
  const [lat2, lon2] = points[lo + 1];
  return [lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t];
}

export function positionAtKm(route: ReferenceRoute, km: number): { lat: number; lon: number } {
  const [lat, lon] = interpolate(route, Math.max(0, Math.min(km, route.totalKm)));
  return { lat, lon };
}

// Lat/lon points spanning [startKm, endKm] (order-independent), with the exact
// boundary positions interpolated — so a highlighted overlay starts/ends
// precisely at the selection edges instead of snapping to a sampled GPS point.
export function pointsInRange(route: ReferenceRoute, startKm: number, endKm: number): [number, number][] {
  const lo = Math.max(0, Math.min(startKm, endKm));
  const hi = Math.min(route.totalKm, Math.max(startKm, endKm));
  const startIndex = indexAtKm(route.cumulativeKm, lo);
  const endIndex = indexAtKm(route.cumulativeKm, hi);
  return [interpolate(route, lo), ...route.points.slice(startIndex + 1, endIndex + 1), interpolate(route, hi)];
}

// Evenly strided copy of [lat, lon] points, capped at maxPoints, always keeping
// the last one — for drawing/fitting a long route without handing the map or
// the camera search every GPS ping.
export function decimate(points: [number, number][], maxPoints: number): [number, number][] {
  if (points.length <= maxPoints) return points;
  const stride = Math.ceil(points.length / maxPoints);
  const out = points.filter((_, i) => i % stride === 0);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}
