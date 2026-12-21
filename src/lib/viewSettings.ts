import type { BasemapId, OverlayId } from "@/lib/mapStyles";

// How the map is drawn (not what is on it).
export interface MapViewSettings {
  basemap: BasemapId;
  overlays: OverlayId[];
  // Color the active route by grade.
  slope: boolean;
  // Distance labels along the active route.
  kmMarkers: boolean;
  // 3D terrain.
  terrain: boolean;
}

export const DEFAULT_VIEW: MapViewSettings = {
  basemap: "satellite",
  overlays: [],
  slope: false,
  kmMarkers: true,
  terrain: true,
};
