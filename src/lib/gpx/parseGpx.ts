// Browser-only GPX parsing via the native DOMParser — no library needed
// (fast-xml-parser is a devDependency used only by Node build scripts and
// shouldn't be pulled into client code). <time> is intentionally ignored:
// v1 of route comparison is distance/elevation-based only.

export class GpxParseError extends Error {}

export interface GpxPoint {
  lat: number;
  lon: number;
  elevationM: number | null;
  // ISO-8601 timestamp when the source file had one (kept for round-tripping).
  time?: string;
}

export function parseGpx(xmlText: string): GpxPoint[] {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new GpxParseError("That file isn't valid XML.");
  }

  const trkpts = doc.querySelectorAll("trk trkseg trkpt");
  if (trkpts.length === 0) {
    throw new GpxParseError("No track points found — is this a GPX track file?");
  }

  const points: GpxPoint[] = [];
  for (const trkpt of trkpts) {
    const lat = Number.parseFloat(trkpt.getAttribute("lat") ?? "");
    const lon = Number.parseFloat(trkpt.getAttribute("lon") ?? "");
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const eleText = trkpt.querySelector("ele")?.textContent;
    const ele = eleText ? Number.parseFloat(eleText) : NaN;
    points.push({ lat, lon, elevationM: Number.isFinite(ele) ? ele : null });
  }

  if (points.length < 2) {
    throw new GpxParseError("This track doesn't have enough points to compare.");
  }
  return points;
}
