import type { GpxPoint } from "@/lib/gpx/parseGpx";

// What a leg between two anchors is routed on. "straight" skips the network.
export type RoutingProfile = "hiking-mountain" | "trekking" | "gravel" | "fastbike" | "car-fast" | "straight";

export const ROUTING_PROFILES: { value: RoutingProfile; label: string }[] = [
  { value: "hiking-mountain", label: "Run / hike" },
  { value: "trekking", label: "Walk / trekking bike" },
  { value: "gravel", label: "Gravel bike" },
  { value: "fastbike", label: "Road bike" },
  { value: "car-fast", label: "Car" },
  { value: "straight", label: "Straight line" },
];

export interface LatLon {
  lat: number;
  lon: number;
}

export interface RoutedLeg {
  // Starts at (about) `from` and ends at (about) `to`; both snapped to the
  // network when routed.
  points: GpxPoint[];
  // True when the network route failed and a straight line was used instead.
  fellBack: boolean;
}

export type RoutingProvider = (from: LatLon, to: LatLon, profile: RoutingProfile, signal?: AbortSignal) => Promise<GpxPoint[]>;

const straight = (from: LatLon, to: LatLon): GpxPoint[] => [
  { lat: from.lat, lon: from.lon, elevationM: null },
  { lat: to.lat, lon: to.lon, elevationM: null },
];

// Routes one leg with `provider`, falling back to a straight line when the
// profile is "straight" or the provider fails (offline, no route found, ...).
export async function routeLeg(
  from: LatLon,
  to: LatLon,
  profile: RoutingProfile,
  provider: RoutingProvider,
  signal?: AbortSignal,
): Promise<RoutedLeg> {
  if (profile === "straight") return { points: straight(from, to), fellBack: false };
  try {
    const points = await provider(from, to, profile, signal);
    if (points.length < 2) throw new Error("empty route");
    return { points, fellBack: false };
  } catch {
    return { points: straight(from, to), fellBack: true };
  }
}
