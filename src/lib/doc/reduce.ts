import { haversineKm } from "@/lib/geo";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import type { GpxFile } from "./types";

// Point reduction (Ramer–Douglas–Peucker). A point is dropped only if the line
// without it stays within `toleranceM` of it, both sideways on the map and in
// elevation (a hill must not flatten out just because it is straight on the
// map). Points the user placed (anchors) and the ends of every segment are
// always kept, so the file stays editable and in one piece.

const M_PER_DEG = 111320;

interface Flat {
  x: number;
  y: number;
  ele: number | null;
}

function project(points: GpxPoint[], from: number, to: number): Flat[] {
  const kx = Math.cos((points[from].lat * Math.PI) / 180) * M_PER_DEG;
  const out: Flat[] = [];
  for (let i = from; i <= to; i++) {
    out.push({ x: (points[i].lon - points[from].lon) * kx, y: (points[i].lat - points[from].lat) * M_PER_DEG, ele: points[i].elevationM });
  }
  return out;
}

// How far `p` is from the chord a→b: the larger of its sideways distance (m)
// and its elevation difference from the chord at the same place (m).
function deviation(p: Flat, a: Flat, b: Flat): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const side = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  if (p.ele === null || a.ele === null || b.ele === null) return side;
  return Math.max(side, Math.abs(p.ele - (a.ele + t * (b.ele - a.ele))));
}

// Indices (within `from`..`to`, both included) to keep.
function simplifyRun(points: GpxPoint[], from: number, to: number, toleranceM: number): number[] {
  if (to - from < 2) return from === to ? [from] : [from, to];
  const flat = project(points, from, to);
  const keep = new Uint8Array(flat.length);
  keep[0] = 1;
  keep[flat.length - 1] = 1;
  const stack: [number, number][] = [[0, flat.length - 1]];
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()!;
    let worst = -1;
    let worstDev = toleranceM;
    for (let i = lo + 1; i < hi; i++) {
      const d = deviation(flat[i], flat[lo], flat[hi]);
      if (d > worstDev) {
        worstDev = d;
        worst = i;
      }
    }
    if (worst === -1) continue;
    keep[worst] = 1;
    stack.push([lo, worst], [worst, hi]);
  }
  const out: number[] = [];
  for (let i = 0; i < flat.length; i++) if (keep[i]) out.push(from + i);
  return out;
}

export interface Reduced {
  segments: GpxPoint[][];
  // Anchors of the single segment, when the file had a single line with anchors.
  anchors?: number[];
}

// Reduces every segment of `file` at `toleranceM`. In a single editable line
// each stretch between anchors is reduced on its own, so the anchors survive.
export function reduceFile(file: Pick<GpxFile, "segments" | "anchors">, toleranceM: number): Reduced {
  const tol = Math.max(0, toleranceM);
  const single = file.segments.length === 1;
  const segments: GpxPoint[][] = [];
  let anchors: number[] | undefined;

  for (const seg of file.segments) {
    if (seg.length < 3) {
      segments.push(seg);
      if (single) anchors = file.anchors;
      continue;
    }
    const cuts =
      single && file.anchors && file.anchors.length >= 2 && file.anchors.every((a) => a >= 0 && a < seg.length)
        ? file.anchors
        : [0, seg.length - 1];
    const keptIndices: number[] = [];
    for (let k = 0; k < cuts.length - 1; k++) {
      const run = simplifyRun(seg, cuts[k], cuts[k + 1], tol);
      // Runs share their end vertex with the next run's start.
      keptIndices.push(...(k === 0 ? run : run.slice(1)));
    }
    segments.push(keptIndices.map((i) => seg[i]));
    if (single && file.anchors) {
      const newIndex = new Map(keptIndices.map((orig, n) => [orig, n]));
      anchors = file.anchors.map((a) => newIndex.get(a)!);
    }
  }
  return { segments, anchors };
}

export function countPoints(segments: GpxPoint[][]): number {
  return segments.reduce((n, s) => n + s.length, 0);
}

// The fewest points `file` can have: the ends of each segment, plus anchors.
export function minimumPoints(file: Pick<GpxFile, "segments" | "anchors">): number {
  if (file.segments.length === 1 && file.anchors) return Math.min(file.segments[0].length, file.anchors.length);
  return file.segments.reduce((n, s) => n + Math.min(s.length, 2), 0);
}

const MAX_TOLERANCE_M = 5000;

// Reduces `file` to at most `target` points, using the smallest tolerance that
// gets there (the fewest points that may be removed, so the closest shape).
// If the target is below minimumPoints the result is as small as it can go.
export function reduceToCount(file: Pick<GpxFile, "segments" | "anchors">, target: number): { reduced: Reduced; toleranceM: number } {
  const goal = Math.max(2, Math.floor(target));
  if (countPoints(file.segments) <= goal) return { reduced: { segments: file.segments, anchors: file.anchors }, toleranceM: 0 };
  let lo = 0;
  let hi = MAX_TOLERANCE_M;
  let best = reduceFile(file, hi);
  if (countPoints(best.segments) > goal) return { reduced: best, toleranceM: hi };
  // The count only ever goes down as the tolerance goes up (close enough that
  // bisecting finds a tolerance within a few cm of the smallest that works).
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const r = reduceFile(file, mid);
    if (countPoints(r.segments) <= goal) {
      best = r;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return { reduced: best, toleranceM: hi };
}

export interface ReduceSummary {
  pointsBefore: number;
  pointsAfter: number;
  // Greatest distance (m) any removed point lies from the new line.
  maxDeviationM: number;
  lengthBeforeKm: number;
  lengthAfterKm: number;
}

function lengthKm(segments: GpxPoint[][]): number {
  let km = 0;
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) km += haversineKm([seg[i - 1].lat, seg[i - 1].lon], [seg[i].lat, seg[i].lon]);
  }
  return km;
}

// Compares a file with its reduced version. `after` must be a subsequence of
// `before` per segment (which is what reduceFile gives).
export function summarizeReduction(before: GpxPoint[][], after: GpxPoint[][]): ReduceSummary {
  let maxDeviationM = 0;
  for (let s = 0; s < before.length; s++) {
    const orig = before[s];
    const kept = after[s];
    let at = 0;
    for (let k = 0; k < kept.length - 1; k++) {
      // Find the next kept point's position in the original, then measure the
      // points between against the chord.
      let next = at + 1;
      while (next < orig.length - 1 && orig[next] !== kept[k + 1]) next++;
      if (next - at > 1) {
        const flat = project(orig, at, next);
        for (let i = 1; i < flat.length - 1; i++) {
          maxDeviationM = Math.max(maxDeviationM, Math.hypot(...sideways(flat[i], flat[0], flat[flat.length - 1])));
        }
      }
      at = next;
    }
  }
  return {
    pointsBefore: countPoints(before),
    pointsAfter: countPoints(after),
    maxDeviationM,
    lengthBeforeKm: lengthKm(before),
    lengthAfterKm: lengthKm(after),
  };
}

// The sideways offset of p from the chord a→b, as an [x, y] vector.
function sideways(p: Flat, a: Flat, b: Flat): [number, number] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return [p.x - (a.x + t * dx), p.y - (a.y + t * dy)];
}
