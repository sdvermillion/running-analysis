export interface PlaceResult {
  name: string;
  lat: number;
  lon: number;
  // [west, south, east, north] when the place has an extent.
  bbox?: [number, number, number, number];
}

export function parseNominatim(json: unknown): PlaceResult[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r): PlaceResult[] => {
    const lat = Number.parseFloat(r?.lat);
    const lon = Number.parseFloat(r?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || typeof r?.display_name !== "string") return [];
    // Nominatim's boundingbox is [south, north, west, east] as strings.
    const bb: number[] | null = Array.isArray(r.boundingbox) ? r.boundingbox.map(Number.parseFloat) : null;
    const bbox =
      bb && bb.length === 4 && bb.every(Number.isFinite)
        ? ([bb[2], bb[0], bb[3], bb[1]] as [number, number, number, number])
        : undefined;
    return [{ name: r.display_name, lat, lon, ...(bbox ? { bbox } : {}) }];
  });
}

// OpenStreetMap's public geocoder (keyless; fine for interactive, low-volume
// use, so callers should only search on submit, never per keystroke).
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "6" });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
  if (!res.ok) throw new Error(`Geocoder responded ${res.status}`);
  return parseNominatim(await res.json());
}
