import { haversineKm } from "@/lib/geo";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import { nearestOnLine } from "./edit";
import type { GpxFile, GpxWaypoint } from "./types";

// Cutting a file at a distance along it. Distances use the same walk as the
// chart and stats (src/lib/gpx/buildProfile.ts: haversine over the points in
// order, with all segments laid end to end), so "2.5 km" here is "2.5 km" on
// the chart. A point that repeats the previous one adds nothing, which is the
// same as buildCumulativeTrack dropping it.

// Cumulative km at each point (index-aligned with `points`).
export function cumulativeKm(points: GpxPoint[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + haversineKm([points[i - 1].lat, points[i - 1].lon], [points[i].lat, points[i].lon]));
  }
  return cum;
}

// The position `km` along the line as a fractional point index: 3.25 is a
// quarter of the way from point 3 to point 4. Clamped to the line.
export function fractionalIndexAtKm(cum: number[], km: number): number {
  const last = cum.length - 1;
  if (last <= 0 || km <= 0) return 0;
  if (km >= cum[last]) return last;
  let lo = 0;
  let hi = last;
  // Largest i with cum[i] <= km.
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= km) lo = mid;
    else hi = mid - 1;
  }
  const span = cum[lo + 1] - cum[lo];
  return span > 0 ? lo + (km - cum[lo]) / span : lo;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpTime(a: string | undefined, b: string | undefined, t: number): string | undefined {
  if (!a || !b) return undefined;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return undefined;
  return new Date(Math.round(lerp(ta, tb, t))).toISOString();
}

// The point at fractional index `f` (interpolated between its neighbours).
export function pointAtIndex(points: GpxPoint[], f: number): GpxPoint {
  const i = Math.min(Math.floor(f), points.length - 1);
  const t = f - i;
  const a = points[i];
  if (t <= 0 || i >= points.length - 1) return { ...a };
  const b = points[i + 1];
  const time = lerpTime(a.time, b.time, t);
  return {
    lat: lerp(a.lat, b.lat, t),
    lon: lerp(a.lon, b.lon, t),
    elevationM: a.elevationM !== null && b.elevationM !== null ? lerp(a.elevationM, b.elevationM, t) : null,
    ...(time ? { time } : {}),
  };
}

// The part of `segments` between fractional indices `from` and `to` (indices
// into all the points laid end to end). Each segment keeps the points inside
// the range plus an interpolated point at each cut; segments left with fewer
// than two points are dropped. A range that falls in the gap between two
// segments touches neither, so gaps stay gaps.
function sliceSegments(segments: GpxPoint[][], from: number, to: number): GpxPoint[][] {
  const flat = segments.flat();
  const out: GpxPoint[][] = [];
  let offset = 0;
  for (const seg of segments) {
    const lo = Math.max(offset, from);
    const hi = Math.min(offset + seg.length - 1, to);
    offset += seg.length;
    if (lo >= hi) continue;
    const pts = [pointAtIndex(flat, lo)];
    for (let i = Math.floor(lo) + 1; i < hi; i++) pts.push(flat[i]);
    pts.push(pointAtIndex(flat, hi));
    out.push(pts);
  }
  return out;
}

// Distance along the line of the closest point on it to each waypoint, or null
// when the line is too short to measure. Waypoints are rarely exactly on the
// line, so "where a waypoint is" means where it is closest.
export function waypointKms(points: GpxPoint[], cum: number[], waypoints: GpxWaypoint[]): (number | null)[] {
  return waypoints.map((w) => {
    const hit = nearestOnLine(points, w.lat, w.lon);
    if (!hit) return null;
    const a = points[hit.index];
    return cum[hit.index] + haversineKm([a.lat, a.lon], [hit.point.lat, hit.point.lon]);
  });
}

// Shortest piece worth keeping, so a click that lands on an end of the route
// doesn't produce a 10 cm file.
const MIN_PIECE_KM = 1e-4;

// Cuts `file` to the stretch from `startKm` to `endKm`, keeping the waypoints
// whose closest point on the line passes `keepWaypoint`. Returns null when the
// stretch is shorter than MIN_PIECE_KM or the file has nothing to cut.
//
// A file that is a single editable line keeps its anchors: those inside the
// stretch carry over and the two cut points become the new ends (which are
// always anchors). Other files have no anchors to keep.
function cutFile(
  file: GpxFile,
  startKm: number,
  endKm: number,
  keepWaypoint: (km: number) => boolean,
): GpxFile | null {
  const flat = file.segments.flat();
  if (flat.length < 2) return null;
  const cum = cumulativeKm(flat);
  const total = cum[cum.length - 1];
  const s = Math.max(0, Math.min(total, startKm));
  const e = Math.max(0, Math.min(total, endKm));
  if (e - s < MIN_PIECE_KM) return null;

  const from = fractionalIndexAtKm(cum, s);
  const to = fractionalIndexAtKm(cum, e);
  const segments = sliceSegments(file.segments, from, to);
  if (segments.length === 0) return null;

  let anchors: number[] | undefined;
  if (file.segments.length === 1 && file.anchors) {
    // Interior vertices start at floor(from) + 1 and sit at new index 1, 2, ...
    const first = Math.floor(from) + 1;
    const inside = file.anchors.filter((a) => a > from && a < to).map((a) => a - first + 1);
    anchors = [0, ...inside, segments[0].length - 1];
  }

  const kms = waypointKms(flat, cum, file.waypoints);
  const waypoints = file.waypoints.filter((_, i) => {
    const km = kms[i];
    return km !== null && keepWaypoint(km);
  });
  return { ...file, segments, anchors, waypoints };
}

// Trims `file` to the stretch from `startKm` to `endKm`. Waypoints whose
// closest point on the route is outside the stretch are removed. Null when the
// stretch is too short to keep.
export function cropFile(file: GpxFile, startKm: number, endKm: number): GpxFile | null {
  const lo = Math.min(startKm, endKm);
  const hi = Math.max(startKm, endKm);
  return cutFile(file, lo, hi, (km) => km >= lo && km <= hi);
}

export function splitName(name: string, part: 1 | 2): string {
  return `${name} (${part}/2)`;
}

// Splits `file` at `atKm` into two files that share the cut point. The
// pieces keep the original's color, so they still read as one route until
// recolored. Each waypoint goes with the piece its closest point is on (one
// exactly at the cut stays with the first). Null when the cut is at or too
// near either end.
export function splitFile(file: GpxFile, atKm: number, ids: [string, string]): [GpxFile, GpxFile] | null {
  const total = cumulativeKm(file.segments.flat()).at(-1) ?? 0;
  if (atKm < MIN_PIECE_KM || total - atKm < MIN_PIECE_KM) return null;
  const first = cutFile(file, 0, atKm, (km) => km <= atKm);
  const second = cutFile(file, atKm, total, (km) => km > atKm);
  if (!first || !second) return null;
  return [
    { ...first, id: ids[0], name: splitName(file.name, 1) },
    { ...second, id: ids[1], name: splitName(file.name, 2) },
  ];
}

// Where on `file` a map position falls: the distance along the route of the
// point on it closest to (lat, lon), and how far (m) that point is from the
// position. Null when the file is too short. A route that crosses itself is
// handled by taking the closest crossing, not by looking the point up again.
export function locateOnFile(file: GpxFile, lat: number, lon: number): { km: number; distanceM: number } | null {
  const flat = file.segments.flat();
  const hit = nearestOnLine(flat, lat, lon);
  if (!hit) return null;
  const a = flat[hit.index];
  const km = cumulativeKm(flat)[hit.index] + haversineKm([a.lat, a.lon], [hit.point.lat, hit.point.lon]);
  return { km, distanceM: hit.distanceM };
}

// Splits `file` at every distance in `atKms` into consecutive pieces (one more
// than the cuts that land inside the route), named "<name> (i/n)". `ids` supplies
// an id per possible piece. Null when no cut is usable.
export function splitFileMany(file: GpxFile, atKms: number[], ids: string[]): GpxFile[] | null {
  const total = cumulativeKm(file.segments.flat()).at(-1) ?? 0;
  const cuts = [...atKms]
    .sort((a, b) => a - b)
    .filter((km, i, all) => km >= MIN_PIECE_KM && total - km >= MIN_PIECE_KM && (i === 0 || km - all[i - 1] >= MIN_PIECE_KM));
  if (cuts.length === 0 || ids.length < cuts.length + 1) return null;
  const bounds = [0, ...cuts, total];
  const pieces: GpxFile[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const lo = bounds[i];
    const hi = bounds[i + 1];
    const last = i === bounds.length - 2;
    const piece = cutFile(file, lo, hi, (km) => (i === 0 ? km <= hi : last ? km > lo : km > lo && km <= hi));
    if (!piece) return null;
    pieces.push({ ...piece, id: ids[i], name: `${file.name} (${i + 1}/${bounds.length - 1})` });
  }
  return pieces;
}
