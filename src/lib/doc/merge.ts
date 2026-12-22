import type { GpxPoint } from "@/lib/gpx/parseGpx";
import type { GpxFile } from "./types";

function sameSpot(a: GpxPoint, b: GpxPoint): boolean {
  return a.lat === b.lat && a.lon === b.lon;
}

export function mergedName(sources: GpxFile[]): string {
  if (sources.length <= 2) return sources.map((f) => f.name).join(" + ");
  return `${sources[0].name} + ${sources.length - 1} more`;
}

// Joins `sources`, in the order given, into one new file. The sources are not
// modified.
//
// When every source is a single line, the result is a single line too, so it
// stays editable: anchors carry over, and a joint where one file ends exactly
// where the next begins is not doubled. If any source has several segments the
// result keeps every segment as it was (and has no anchors), because gaps
// between segments must stay gaps. Waypoints from all sources are kept.
export function mergeFiles(sources: GpxFile[], id: string, color: string): GpxFile {
  const waypoints = sources.flatMap((f) => f.waypoints);
  const base = { id, name: mergedName(sources), color, visible: true, waypoints };

  if (sources.some((f) => f.segments.length !== 1)) {
    return { ...base, segments: sources.flatMap((f) => f.segments) };
  }

  const points: GpxPoint[] = [];
  const anchors: number[] = [];
  for (const file of sources) {
    const line = file.segments[0];
    if (line.length === 0) continue;
    // Drop a first vertex that repeats the previous file's last one; the
    // previous file's last anchor already stands for it.
    const skip = points.length > 0 && sameSpot(points[points.length - 1], line[0]) ? 1 : 0;
    const offset = points.length - skip;
    const own = file.anchors ?? (line.length > 1 ? [0, line.length - 1] : [0]);
    for (const a of own) if (a >= skip) anchors.push(a + offset);
    points.push(...line.slice(skip));
  }
  return { ...base, segments: [points], anchors: points.length >= 2 ? anchors : undefined };
}
