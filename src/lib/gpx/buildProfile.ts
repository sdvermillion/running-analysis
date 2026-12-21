import { haversineKm } from "@/lib/geo";
import type { RouteGradientPoint } from "@/lib/routeProfile";
import type { GpxPoint } from "./parseGpx";

// Short window/step: a wide (e.g. 300m) window would flatten real terrain on a
// typical single-activity track, a few to a few dozen km long.
const SMOOTHING_WINDOW_KM = 0.05;
const RESAMPLE_STEP_KM = 0.02;

export interface BuildProfileResult {
  profile: RouteGradientPoint[];
  hasElevation: boolean;
}

// Drops stationary GPS pings (zero distance from the previous kept point) so
// cumulative km stays strictly increasing. `kept` is the surviving points,
// index-aligned with cumKm, so geometry and profile share one km axis.
export function buildCumulativeTrack(points: GpxPoint[]): { cumKm: number[]; ele: number[]; kept: GpxPoint[] } {
  const cumKm: number[] = [0];
  const ele: number[] = [points[0].elevationM ?? 0];
  const kept: GpxPoint[] = [points[0]];
  let prev: [number, number] = [points[0].lat, points[0].lon];
  let lastEle = points[0].elevationM ?? 0;
  let cumulative = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const d = haversineKm(prev, [p.lat, p.lon]);
    if (d <= 0) continue;
    cumulative += d;
    cumKm.push(cumulative);
    // Carry forward the last known elevation for a point missing <ele>.
    if (p.elevationM !== null) lastEle = p.elevationM;
    ele.push(lastEle);
    kept.push(p);
    prev = [p.lat, p.lon];
  }
  return { cumKm, ele, kept };
}

// Symmetric distance-windowed moving average — same two-pointer O(n) sweep

function smoothElevation(cumKm: number[], ele: number[], windowKm: number): number[] {
  const half = windowKm / 2;
  const smoothed: number[] = new Array(cumKm.length);
  let lo = 0;
  let hi = 0;
  let sum = 0;
  for (let i = 0; i < cumKm.length; i++) {
    while (hi < cumKm.length && cumKm[hi] - cumKm[i] <= half) sum += ele[hi++];
    while (cumKm[i] - cumKm[lo] > half) sum -= ele[lo++];
    smoothed[i] = sum / (hi - lo);
  }
  return smoothed;
}

function resample(cumKm: number[], smoothedEle: number[], stepKm: number): { km: number; ele: number }[] {
  const totalKm = cumKm[cumKm.length - 1];
  const out: { km: number; ele: number }[] = [];
  let idx = 0;
  for (let km = 0; km <= totalKm; km += stepKm) {
    while (idx < cumKm.length - 2 && cumKm[idx + 1] < km) idx++;
    const kmLo = cumKm[idx];
    const kmHi = cumKm[idx + 1];
    const t = kmHi === kmLo ? 0 : (km - kmLo) / (kmHi - kmLo);
    const ele = smoothedEle[idx] + (smoothedEle[idx + 1] - smoothedEle[idx]) * t;
    out.push({ km, ele });
  }
  // Always include the true final point so the profile's total km matches
  // the track's actual cumulative distance, not the last resample step.
  if (out.length === 0 || out[out.length - 1].km < totalKm) {
    out.push({ km: totalKm, ele: smoothedEle[smoothedEle.length - 1] });
  }
  return out;
}

export function buildGradientProfile(points: GpxPoint[]): BuildProfileResult {
  const { cumKm, ele } = buildCumulativeTrack(points);
  const totalKm = cumKm[cumKm.length - 1];
  const hasElevation = points.some((p) => p.elevationM !== null);

  if (!hasElevation || totalKm <= 0) {
    return {
      profile: [
        { km: 0, gradientPercent: 0, elevationM: 0 },
        { km: totalKm, gradientPercent: 0, elevationM: 0 },
      ],
      hasElevation: false,
    };
  }

  const smoothed = smoothElevation(cumKm, ele, SMOOTHING_WINDOW_KM);
  const resampled = resample(cumKm, smoothed, RESAMPLE_STEP_KM);

  const profile: RouteGradientPoint[] = [{ km: 0, gradientPercent: 0, elevationM: resampled[0].ele }];
  for (let i = 1; i < resampled.length; i++) {
    const dKm = resampled[i].km - resampled[i - 1].km;
    const dEleM = resampled[i].ele - resampled[i - 1].ele;
    const gradientPercent = dKm === 0 ? 0 : (dEleM / (dKm * 1000)) * 100;
    profile.push({ km: resampled[i].km, gradientPercent, elevationM: resampled[i].ele });
  }
  return { profile, hasElevation: true };
}
