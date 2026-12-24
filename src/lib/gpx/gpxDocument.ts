import { GpxParseError, type GpxPoint } from "./parseGpx";
import type { GpxWaypoint } from "@/lib/doc/types";

export interface GpxDocument {
  segments: GpxPoint[][];
  waypoints: GpxWaypoint[];
}

function readPoint(el: Element): GpxPoint | null {
  const lat = Number.parseFloat(el.getAttribute("lat") ?? "");
  const lon = Number.parseFloat(el.getAttribute("lon") ?? "");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const ele = Number.parseFloat(el.querySelector("ele")?.textContent ?? "");
  const time = el.querySelector("time")?.textContent?.trim();
  return { lat, lon, elevationM: Number.isFinite(ele) ? ele : null, ...(time ? { time } : {}) };
}

// Full-document GPX parse: every <trkseg> and <rte> becomes a segment, <wpt>
// becomes a waypoint, and <time> is kept so a file survives an import/export
// round trip. (parseGpx stays the flat, comparison-only reader.)
export function parseGpxDocument(xmlText: string): GpxDocument {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new GpxParseError("That file isn't valid XML.");
  }

  const segments: GpxPoint[][] = [];
  const collect = (nodes: Iterable<Element>, pointSelector: string) => {
    for (const node of nodes) {
      const pts = [...node.querySelectorAll(pointSelector)].map(readPoint).filter((p): p is GpxPoint => p !== null);
      if (pts.length > 0) segments.push(pts);
    }
  };
  collect(doc.querySelectorAll("trk trkseg"), "trkpt");
  collect(doc.querySelectorAll("rte"), "rtept");

  if (segments.reduce((n, s) => n + s.length, 0) < 2) {
    throw new GpxParseError("No track points found — is this a GPX track file?");
  }

  const waypoints: GpxWaypoint[] = [];
  for (const wpt of doc.querySelectorAll("gpx > wpt")) {
    const p = readPoint(wpt);
    if (!p) continue;
    const desc = wpt.querySelector("desc")?.textContent?.trim();
    const sym = wpt.querySelector("sym")?.textContent?.trim();
    waypoints.push({
      lat: p.lat,
      lon: p.lon,
      elevationM: p.elevationM,
      name: wpt.querySelector("name")?.textContent?.trim() ?? "",
      ...(desc ? { desc } : {}),
      ...(sym ? { sym } : {}),
    });
  }
  return { segments, waypoints };
}
