"use client";

import { useEffect, useMemo } from "react";
import { Map, MapControls, useMap } from "@/components/ui/map";
import EditLayer, { type EditLayerProps } from "@/components/EditLayer";
import MapToolbar from "@/components/MapToolbar";
import { buildMapStyle } from "@/lib/mapStyles";
import type { MapViewSettings } from "@/lib/viewSettings";

// Centers on the user if they allow it; otherwise stays on the world view.
function LocateOnce() {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (!map || !isLoaded || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => map.jumpTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 13 }),
      () => {},
      { timeout: 5000 },
    );
  }, [map, isLoaded]);
  return null;
}

// A bare map for starting a route when no file is open yet. The first two
// clicks (handled by EditLayer's "new" tool) create the file, which swaps this
// view for the normal workspace.
export default function DraftMapView({
  view,
  onViewChange,
  ...props
}: Omit<EditLayerProps, "file" | "tool" | "fileCount"> & {
  view: MapViewSettings;
  onViewChange: (next: MapViewSettings) => void;
}) {
  const overlayKey = view.overlays.join(",");
  const mapStyle = useMemo(
    () => buildMapStyle(view.basemap, new Set(overlayKey ? (overlayKey.split(",") as MapViewSettings["overlays"]) : [])),
    [view.basemap, overlayKey],
  );
  return (
    <div className="h-[100dvh] w-screen">
      <Map
        center={[10, 30]}
        zoom={2}
        projection={{ type: "mercator" }}
        attributionControl={false}
        styles={{ light: mapStyle, dark: mapStyle }}
      >
        <LocateOnce />
        <MapControls showZoom showCompass showLocate />
        <MapToolbar view={view} onViewChange={onViewChange} hasRoute={false} />
        <EditLayer {...props} file={null} fileCount={0} tool="new" />
      </Map>
    </div>
  );
}
