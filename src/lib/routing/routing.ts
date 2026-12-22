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

// Why a leg fell back to a straight line.
export type RoutingFailure = "timeout" | "unavailable";

export interface RoutedLeg {
  // Starts at (about) `from` and ends at (about) `to`; both snapped to the
  // network when routed.
  points: GpxPoint[];
  // True when the network route failed and a straight line was used instead.
  fellBack: boolean;
  // Set exactly when `fellBack` is true.
  failure?: RoutingFailure;
}

// How long a leg may take before it is given up on. A hung request would
// otherwise block every edit queued behind it.
export const ROUTING_TIMEOUT_MS = 12_000;

export function fallbackMessage(failure: RoutingFailure): string {
  return failure === "timeout"
    ? "Routing timed out, drew a straight line instead."
    : "Routing unavailable here, drew a straight line instead.";
}

export type RoutingProvider = (from: LatLon, to: LatLon, profile: RoutingProfile, signal?: AbortSignal) => Promise<GpxPoint[]>;

const straight = (from: LatLon, to: LatLon): GpxPoint[] => [
  { lat: from.lat, lon: from.lon, elevationM: null },
  { lat: to.lat, lon: to.lon, elevationM: null },
];

// Routes one leg with `provider`, falling back to a straight line when the
// profile is "straight" or the provider fails (offline, no route found, or no
// answer within `timeoutMs`). The provider is also told to abort on timeout,
// but a provider that ignores that is still cut off.
export async function routeLeg(
  from: LatLon,
  to: LatLon,
  profile: RoutingProfile,
  provider: RoutingProvider,
  signal?: AbortSignal,
  timeoutMs: number = ROUTING_TIMEOUT_MS,
): Promise<RoutedLeg> {
  if (profile === "straight") return { points: straight(from, to), fellBack: false };
  const ctl = new AbortController();
  const abort = () => ctl.abort();
  signal?.addEventListener("abort", abort);
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      ctl.abort();
      reject(new Error("routing timed out"));
    }, timeoutMs);
  });
  try {
    const points = await Promise.race([provider(from, to, profile, ctl.signal), deadline]);
    if (points.length < 2) throw new Error("empty route");
    return { points, fellBack: false };
  } catch {
    return { points: straight(from, to), fellBack: true, failure: timedOut ? "timeout" : "unavailable" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
