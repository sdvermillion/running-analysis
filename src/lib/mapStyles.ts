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

// --- Basemaps and overlays (the layer switcher) -----------------------------

export type BasemapId = "satellite" | "osm" | "topo" | "cyclosm";
export type OverlayId = "hillshade" | "hiking" | "cycling";

export const BASEMAPS: { id: BasemapId; label: string }[] = [
  { id: "satellite", label: "Satellite" },
  { id: "osm", label: "OpenStreetMap" },
  { id: "topo", label: "OpenTopoMap" },
  { id: "cyclosm", label: "CyclOSM" },
];

export const OVERLAYS: { id: OverlayId; label: string }[] = [
  { id: "hillshade", label: "Hillshade" },
  { id: "hiking", label: "Hiking trails" },
  { id: "cycling", label: "Cycling routes" },
];

const OSM_ATTRIBUTION = "&copy; OpenStreetMap contributors";

const RASTER_BASEMAPS: Record<
  Exclude<BasemapId, "satellite">,
  { tiles: string[]; maxzoom: number; attribution: string }
> = {
  osm: { tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], maxzoom: 19, attribution: OSM_ATTRIBUTION },
  topo: {
    tiles: ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
    maxzoom: 17,
    attribution: `${OSM_ATTRIBUTION}, SRTM | &copy; OpenTopoMap (CC-BY-SA)`,
  },
  cyclosm: {
    tiles: ["a", "b", "c"].map((s) => `https://${s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png`),
    maxzoom: 20,
    attribution: `${OSM_ATTRIBUTION} | &copy; CyclOSM`,
  },
};

const TRAIL_OVERLAYS = {
  hiking: "https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png",
  cycling: "https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png",
} as const;

// The full style for a basemap plus the chosen overlays. Overlays live in the
// style itself so a basemap switch (a full style reload) carries them along.
export function buildMapStyle(basemap: BasemapId, overlays: ReadonlySet<OverlayId>): MapLibreGL.StyleSpecification {
  const sources: MapLibreGL.StyleSpecification["sources"] = {};
  const layers: MapLibreGL.StyleSpecification["layers"] = [];

  if (basemap === "satellite") {
    Object.assign(sources, SATELLITE_STYLE.sources);
    layers.push(...SATELLITE_STYLE.layers);
  } else {
    const b = RASTER_BASEMAPS[basemap];
    sources[basemap] = {
      type: "raster",
      tiles: b.tiles,
      tileSize: 256,
      maxzoom: b.maxzoom,
      attribution: b.attribution,
    };
    layers.push({ id: `${basemap}-layer`, type: "raster", source: basemap });
  }

  if (overlays.has("hillshade")) {
    sources["hillshade-dem"] = {
      type: "raster-dem",
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      tileSize: 256,
      encoding: "terrarium",
      maxzoom: 15,
    };
    layers.push({
      id: "hillshade-layer",
      type: "hillshade",
      source: "hillshade-dem",
      paint: { "hillshade-exaggeration": 0.6 },
    });
  }
  for (const id of ["hiking", "cycling"] as const) {
    if (!overlays.has(id)) continue;
    sources[`${id}-trails`] = {
      type: "raster",
      tiles: [TRAIL_OVERLAYS[id]],
      tileSize: 256,
      maxzoom: 18,
      attribution: "Trails &copy; Waymarked Trails",
    };
    layers.push({ id: `${id}-trails-layer`, type: "raster", source: `${id}-trails`, paint: { "raster-opacity": 0.85 } });
  }

  return { version: 8, sources, layers, sky: SATELLITE_STYLE.sky };
}
