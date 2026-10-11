import type * as MapLibreGL from "maplibre-gl";

// Esri's free, no-API-key World Imagery raster tiles — real aerial/satellite
// photography. Shared by any map that wants the same look as the main
// dashboard (GsrMap) regardless of the viewer's OS light/dark preference:
// pass this as both the `light` and `dark` style so the map wrapper's
// auto dark-mode detection (which the rest of this app doesn't otherwise
// use — there's no app-wide theme toggle) never causes a mismatched map.
export const SATELLITE_STYLE: MapLibreGL.StyleSpecification = {
  version: 8,
  sources: {
    "esri-satellite": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      // Esri's World Imagery tops out around z19 in most areas; capping it
      // stops MapLibre from requesting deeper zooms that don't exist.
      maxzoom: 19,
      attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    },
  },
  layers: [{ id: "esri-satellite-layer", type: "raster", source: "esri-satellite" }],
  // Without this, MapLibre renders nothing above the horizon at steep
  // pitch angles, so the area beyond the terrain shows through as the
  // canvas's black clear color instead of sky.
  sky: { "sky-color": "#87ceeb", "horizon-color": "#bcdcf0", "sky-horizon-blend": 0.8 },
};
