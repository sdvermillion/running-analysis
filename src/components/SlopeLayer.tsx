"use client";

import { useEffect, useMemo } from "react";
import type * as MapLibreGL from "maplibre-gl";
import { useMap } from "@/components/ui/map";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { slopeSegments } from "@/lib/slopeSegments";

const SOURCE_ID = "slope-route";
const LAYER_ID = "slope-route-layer";
// MapRoute's layer for the selected section; the grade colors sit just under it.
const BELOW_LAYER_ID = "route-layer-selection";

// The route drawn in grade colors: one GeoJSON line per run of similar grade,
// colored by a data-driven paint property.
export default function SlopeLayer({ route }: { route: ReferenceRoute }) {
  const { map, isLoaded } = useMap();
  const data = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: slopeSegments(route).map((s) => ({
        type: "Feature",
        properties: { color: s.color },
        geometry: { type: "LineString", coordinates: s.coordinates },
      })),
    }),
    [route],
  );

  useEffect(() => {
    if (!map || !isLoaded) return;
    const source = map.getSource(SOURCE_ID) as MapLibreGL.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource(SOURCE_ID, { type: "geojson", data });
    map.addLayer(
      {
        id: LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 4, "line-opacity": 0.95 },
      },
      map.getLayer(BELOW_LAYER_ID) ? BELOW_LAYER_ID : undefined,
    );
  }, [map, isLoaded, data]);

  useEffect(() => {
    if (!map || !isLoaded) return;
    return () => {
      try {
        if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
        if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID);
      } catch {
        // style may be mid-reload
      }
    };
  }, [map, isLoaded]);

  return null;
}
