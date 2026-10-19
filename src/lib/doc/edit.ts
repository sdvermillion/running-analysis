import type { GpxPoint } from "@/lib/gpx/parseGpx";

// A single editable line: all its vertices plus the indices of the "anchors"
// (the points a user placed, which routed legs run between). Anchors are
// strictly increasing, and the first and last vertices are always anchors.
export interface EditableTrack {
  points: GpxPoint[];
  anchors: number[];
}

export function initTrack(points: GpxPoint[], anchors?: number[]): EditableTrack {
  const valid =
    anchors &&
    anchors.length >= 2 &&
    anchors[0] === 0 &&
    anchors[anchors.length - 1] === points.length - 1 &&
    anchors.every((a, i) => i === 0 || a > anchors[i - 1]);
  return { points, anchors: valid ? anchors : [0, points.length - 1] };
}

// Adds a routed leg after the last anchor. `leg` starts at that anchor, so its
// first vertex is dropped.
export function appendLeg(track: EditableTrack, leg: GpxPoint[]): EditableTrack {
  const points = [...track.points, ...leg.slice(1)];
  return { points, anchors: [...track.anchors, points.length - 1] };
}

// Moves anchor `k` to the end of `before` (a leg from anchor k-1) and the start
// of `after` (a leg to anchor k+1). Pass null for the leg that doesn't exist at
// either end of the line; `at` is the new anchor position then.
export function replaceAnchor(
  track: EditableTrack,
  k: number,
  legs: { before: GpxPoint[] | null; after: GpxPoint[] | null; at: GpxPoint },
): EditableTrack {
  const { points, anchors } = track;
  const last = anchors.length - 1;
  const head = k > 0 ? points.slice(0, anchors[k - 1]) : [];
  const before = legs.before ?? [legs.at];
  const newAnchor = head.length + before.length - 1;
  const afterTail = legs.after ? legs.after.slice(1) : [];
  const rest = k < last ? points.slice(anchors[k + 1] + 1) : [];
  const nextPoints = [...head, ...before, ...afterTail, ...rest];

  const nextAnchors = anchors.slice(0, k);
  nextAnchors.push(newAnchor);
  if (k < last) {
    const nextAnchor = newAnchor + afterTail.length;
    const delta = nextAnchor - anchors[k + 1];
    nextAnchors.push(nextAnchor, ...anchors.slice(k + 2).map((a) => a + delta));
  }
  return { points: nextPoints, anchors: nextAnchors };
}

// Removes anchor `k`, joining its neighbours with `bridge` (a leg from anchor
// k-1 to anchor k+1; ignored at the ends). Keeps at least two anchors.
export function removeAnchor(track: EditableTrack, k: number, bridge: GpxPoint[] | null): EditableTrack {
  const { points, anchors } = track;
  if (anchors.length <= 2) return track;
  const last = anchors.length - 1;
  if (k === 0) {
    const cut = anchors[1];
    return { points: points.slice(cut), anchors: anchors.slice(1).map((a) => a - cut) };
  }
  if (k === last) {
    return { points: points.slice(0, anchors[last - 1] + 1), anchors: anchors.slice(0, last) };
  }
  const join = bridge ?? [points[anchors[k - 1]], points[anchors[k + 1]]];
  const nextPoints = [...points.slice(0, anchors[k - 1]), ...join, ...points.slice(anchors[k + 1] + 1)];
  const delta = anchors[k - 1] + join.length - 1 - anchors[k + 1];
  return {
    points: nextPoints,
    anchors: [...anchors.slice(0, k), anchors[k - 1] + join.length - 1, ...anchors.slice(k + 2).map((a) => a + delta)],
  };
}

export interface NearestOnLine {
  // Index of the vertex that starts the closest segment.
  index: number;
  point: GpxPoint;
  distanceM: number;
}

const M_PER_DEG = 111320;

// Closest point on the polyline to (lat, lon), using a local flat projection —
// accurate at the metre scale a click tolerance needs.
export function nearestOnLine(points: GpxPoint[], lat: number, lon: number): NearestOnLine | null {
  if (points.length < 2) return null;
  const kx = Math.cos((lat * Math.PI) / 180) * M_PER_DEG;
  let best: NearestOnLine | null = null;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const ax = (a.lon - lon) * kx;
    const ay = (a.lat - lat) * M_PER_DEG;
    const dx = (b.lon - a.lon) * kx;
    const dy = (b.lat - a.lat) * M_PER_DEG;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const distanceM = Math.hypot(ax + t * dx, ay + t * dy);
    if (!best || distanceM < best.distanceM) {
      const ele =
        a.elevationM !== null && b.elevationM !== null ? a.elevationM + t * (b.elevationM - a.elevationM) : null;
      best = {
        index: i,
        distanceM,
        point: { lat: a.lat + t * (b.lat - a.lat), lon: a.lon + t * (b.lon - a.lon), elevationM: ele },
      };
    }
  }
  return best;
}

// Makes `point` (on the line, just after vertex `index`) a new anchor without
// changing the geometry.
export function insertAnchor(track: EditableTrack, index: number, point: GpxPoint): EditableTrack {
  const points = [...track.points.slice(0, index + 1), point, ...track.points.slice(index + 1)];
  const anchors = track.anchors.map((a) => (a > index ? a + 1 : a));
  const pos = anchors.findIndex((a) => a > index);
  anchors.splice(pos === -1 ? anchors.length : pos, 0, index + 1);
  return { points, anchors };
}
