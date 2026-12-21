"use client";

import { useMemo } from "react";
import { MapMarker, MarkerContent } from "@/components/ui/map";
import { formatDistance, fromUnit, toUnit, type Unit } from "@/lib/format";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { positionAtKm } from "@/lib/routeGeometry";

const MAX_MARKERS = 60;
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500];

// Smallest "nice" step (in the display unit) that keeps the count under the cap.
export function markerStep(totalInUnit: number): number {
  return STEPS.find((s) => totalInUnit / s <= MAX_MARKERS) ?? STEPS[STEPS.length - 1];
}

// Distance labels along the route at whole km (or mi), thinned out on long routes.
export default function DistanceMarkers({ route, unit }: { route: ReferenceRoute; unit: Unit }) {
  const markers = useMemo(() => {
    const total = toUnit(route.totalKm, unit);
    const step = markerStep(total);
    const out: { value: number; lat: number; lon: number }[] = [];
    for (let v = step; v < total; v += step) {
      out.push({ value: v, ...positionAtKm(route, fromUnit(v, unit)) });
    }
    return out;
  }, [route, unit]);

  return (
    <>
      {markers.map((m) => (
        <MapMarker key={m.value} longitude={m.lon} latitude={m.lat}>
          <MarkerContent>
            <div
              className="pointer-events-none rounded-full bg-label px-1.5 py-px text-2xs font-medium text-label-foreground tabular-nums shadow-marker"
              aria-label={formatDistance(fromUnit(m.value, unit), unit, 0)}
            >
              {m.value}
            </div>
          </MarkerContent>
        </MapMarker>
      ))}
    </>
  );
}
