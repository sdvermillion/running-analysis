import type { GpxPoint } from "@/lib/gpx/parseGpx";
import type { RoutingProvider } from "./routing";

// BRouter's public instance: keyless, CORS-open, returns elevation per vertex.
const BROUTER_URL = "https://brouter.de/brouter";

export function parseBrouterGeoJson(json: unknown): GpxPoint[] {
  const coords = (json as { features?: { geometry?: { coordinates?: number[][] } }[] })?.features?.[0]?.geometry
    ?.coordinates;
  if (!Array.isArray(coords)) throw new Error("Unexpected BRouter response");
  return coords.map(([lon, lat, ele]) => ({ lat, lon, elevationM: Number.isFinite(ele) ? ele : null }));
}

export const brouterProvider: RoutingProvider = async (from, to, profile, signal) => {
  const params = new URLSearchParams({
    lonlats: `${from.lon},${from.lat}|${to.lon},${to.lat}`,
    profile,
    alternativeidx: "0",
    format: "geojson",
  });
  const res = await fetch(`${BROUTER_URL}?${params}`, { signal });
  if (!res.ok) throw new Error(`BRouter responded ${res.status}`);
  return parseBrouterGeoJson(await res.json());
};
