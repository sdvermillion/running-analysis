"use client";

import { useEffect } from "react";
import * as MapLibreGL from "maplibre-gl";
import { useMap } from "@/components/ui/map";
import { currentBearing, fitCameraToRoute } from "@/lib/routeCamera";
import type { ReferenceRoute } from "@/lib/referenceRoute";

// Children of the route tool's 3D map: terrain, attribution, and resize refitting.

// AWS's public "Terrarium" elevation tiles — free, no API key, same source
// MapLibre's own 3D terrain examples use. No separate hillshade layer here —
// the terrain mesh's own lighting shades the satellite imagery draped over it.
const TERRAIN_SOURCE_ID = "route-terrain-dem";
const TERRAIN_EXAGGERATION = 1.5;

// A resize forces MapLibre to re-tessellate the terrain mesh for the new
// canvas size — the expensive part, not the canvas resize itself. Dropping
// terrain the instant a resize starts and restoring it once resizing has
// stopped for this long turns every resize (and, on a touch device, every
// intermediate frame of one) flat and cheap, paying the mesh cost once at
// the end instead of on each event.
const RESIZE_SETTLE_MS = 250;

export function TerrainLayer() {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded) return;

    if (!map.getSource(TERRAIN_SOURCE_ID)) {
      map.addSource(TERRAIN_SOURCE_ID, {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        tileSize: 256,
        encoding: "terrarium",
        maxzoom: 15,
      });
    }
    map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: TERRAIN_EXAGGERATION });

    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      map.setTerrain(null);
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = null;
        map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: TERRAIN_EXAGGERATION });
      }, RESIZE_SETTLE_MS);
    };
    map.on("resize", onResize);

    return () => {
      map.off("resize", onResize);
      if (settleTimer) clearTimeout(settleTimer);
      try {
        map.setTerrain(null);
        if (map.getSource(TERRAIN_SOURCE_ID)) map.removeSource(TERRAIN_SOURCE_ID);
      } catch {
        // style may be mid-reload
      }
    };
  }, [map, isLoaded]);

  return null;
}

// MapLibre's default attribution control lands bottom-right, the same corner
// as MapControls' zoom/compass/fullscreen stack — so it defaults to the
// bottom-left.
export function MapAttribution({ position = "bottom-left" }: { position?: "bottom-left" | "bottom-right" }) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded) return;

    const control = new MapLibreGL.AttributionControl({ compact: true });
    map.addControl(control, position);

    return () => {
      try {
        map.removeControl(control);
      } catch {
        // style may be mid-reload
      }
    };
  }, [map, isLoaded, position]);

  return null;
}

// Re-fits the camera whenever the map resizes after the initial mount (e.g.
// a device rotation or the browser window being resized). The initial fit
// itself is baked into the map's starting camera by computeInitialCamera, so
// this deliberately does *not* run a fit on mount — only on later resizes.
export function ResizeRefitter({ route }: { route: ReferenceRoute }) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded) return;

    function applyFit() {
      const container = map!.getContainer();
      const vw = container.clientWidth;
      const vh = container.clientHeight;
      if (!vw || !vh) return;

      const bearing = currentBearing(route, vw, vh);
      const pitch = map!.getPitch();
      const { center, zoom } = fitCameraToRoute(map!, route, bearing, pitch, vw, vh);
      map!.jumpTo({ center, zoom, bearing, pitch });
    }

    map.on("resize", applyFit);
    return () => {
      map.off("resize", applyFit);
    };
  }, [map, isLoaded, route]);

  return null;
}
