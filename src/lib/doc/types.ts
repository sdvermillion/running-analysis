import type { GpxPoint } from "@/lib/gpx/parseGpx";

export interface GpxWaypoint {
  lat: number;
  lon: number;
  elevationM: number | null;
  name: string;
  desc?: string;
  // The GPX <sym> value: a symbol name that picks the icon (see lib/waypointTypes.ts).
  sym?: string;
}

// One file in the workspace. Tracks and routes from a source GPX are flattened
// to segments: each segment is a continuous run of points.
export interface GpxFile {
  id: string;
  name: string;
  // Literal color (map paint values can't use Tailwind classes).
  color: string;
  visible: boolean;
  segments: GpxPoint[][];
  // Anchor vertex indices of segments[0] (see lib/doc/edit.ts); absent until the file is first edited.
  anchors?: number[];
  waypoints: GpxWaypoint[];
}

export function filePoints(file: GpxFile): GpxPoint[] {
  return file.segments.flat();
}
