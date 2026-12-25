"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as MapLibreGL from "maplibre-gl";
import { Map, MapControls, MapMarker, MarkerContent, MarkerLabel, MapRoute, useMap } from "@/components/ui/map";
import EditLayer, { type EditLayerProps } from "@/components/EditLayer";
import { MapAttribution, ResizeRefitter, TerrainLayer } from "@/components/MapLayers";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { decimate, pointsInRange, positionAtKm } from "@/lib/routeGeometry";
import { formatDistance, type Unit } from "@/lib/format";
import { CLIP_PALETTE } from "@/lib/clipPalette";
import type { GpxFile } from "@/lib/doc/types";
import type { ImportedRouteSpan } from "@/lib/importedRoute";
import DistanceMarkers from "@/components/DistanceMarkers";
import MapToolbar from "@/components/MapToolbar";
import SlopeLayer from "@/components/SlopeLayer";
import { buildMapStyle } from "@/lib/mapStyles";
import type { MapViewSettings } from "@/lib/viewSettings";
import { computeInitialCamera, currentBearing, INITIAL_PITCH, type CameraFit } from "@/lib/routeCamera";

// MapRoute's `color` is a literal paint value, not a Tailwind class, so it
// can't reference the --primary CSS variable directly.
const PRIMARY_COLOR = "#e03910";

// The full-route line is drawn from a strided copy — a long GPX can have
// hundreds of thousands of points, far more than a line layer needs.
const FULL_ROUTE_MAX_POINTS = 5000;

// A request to move the camera, from the route tool's toolbar/presets. `id`
// changes per request so asking for the same kind twice still moves it.
export interface CameraRequest {
  kind: "selection" | "route";
  id: number;
}

export interface RouteToolMapProps {
  // Phones: the Files panel content, shown from the top bar.
  filesPanel?: React.ReactNode;
  route: ReferenceRoute;
  startKm: number;
  endKm: number;
  cameraRequest: CameraRequest | null;
  unit: Unit;
  // The km hovered on the elevation chart, marked on the route (null = none).
  hoverKm: number | null;
  // Where each imported clip's effort lands on the route (importedSequenceSpans),
  // in clip order — drawn in the clip's own color, like the elevation chart's
  // highlight.
  importedSpans?: ImportedRouteSpan[];
  // The cascade's repeats, drawn as thinner, fainter lines in the same colours.
  ghostSpans?: { startKm: number; endKm: number; sourceIndex: number }[];
  // Other visible workspace files, drawn in their own color under the route.
  otherFiles?: GpxFile[];
  // Editing state and handlers; the route is read-only on the map without it.
  edit?: EditLayerProps;
  view: MapViewSettings;
  onViewChange: (next: MapViewSettings) => void;
}

// Spans shorter than this (e.g. saturated at the route's end) would draw as a
// dot, so they're skipped.
const MIN_SPAN_KM = 0.001;

// Screen padding around a framed selection, clear of the site header on top
// and the zoom controls on the right.
const SELECTION_FIT_PADDING = { top: 110, bottom: 40, left: 40, right: 64 };

function CameraController({
  route,
  request,
  selection,
}: {
  route: ReferenceRoute;
  request: CameraRequest | null;
  selection: [number, number][];
}) {
  const { map, isLoaded } = useMap();
  // Read at request time only — following every drag would fight the user.
  const selectionRef = useRef(selection);
  const routeRef = useRef(route);
  useEffect(() => {
    selectionRef.current = selection;
    routeRef.current = route;
  });

  useEffect(() => {
    if (!map || !isLoaded || !request) return;
    const bearing = map.getBearing();
    const pitch = map.getPitch();
    const route = routeRef.current;
    if (request.kind === "route") {
      const { clientWidth: w, clientHeight: h } = map.getContainer();
      const routeBearing = currentBearing(route, w, h);
      // Fit against a blank scratch map, as the initial load does — fitting
      // on the live map means ~20 jumpTo + project-every-route-point passes
      // with 3D terrain on, each projection doing an elevation-tile lookup,
      // which froze the page for many seconds on "whole route".
      const { center, zoom } = computeInitialCamera(route, w, h, routeBearing, pitch);
      map.easeTo({ center, zoom, bearing: routeBearing, duration: 800 });
      return;
    }
    const coords = selectionRef.current;
    if (coords.length < 2) return;
    const bounds = coords.reduce(
      (b, c) => b.extend(c),
      new MapLibreGL.LngLatBounds(coords[0], coords[0]),
    );
    map.fitBounds(bounds, { padding: SELECTION_FIT_PADDING, bearing, pitch, duration: 800, maxZoom: 14 });
  }, [map, isLoaded, request]);

  return null;
}

export default function RouteToolMap({
  route,
  startKm,
  endKm,
  cameraRequest,
  unit,
  hoverKm,
  importedSpans,
  ghostSpans,
  otherFiles,
  edit,
  view,
  onViewChange,
  filesPanel,
}: RouteToolMapProps) {
  // A new style object triggers a full style reload in the map wrapper, so only
  // rebuild it when the basemap or overlays actually change.
  const overlayKey = view.overlays.join(",");
  const mapStyle = useMemo(
    () => buildMapStyle(view.basemap, new Set(overlayKey ? (overlayKey.split(",") as MapViewSettings["overlays"]) : [])),
    [view.basemap, overlayKey],
  );
  const hoverPoint = hoverKm === null ? null : positionAtKm(route, hoverKm);
  const containerRef = useRef<HTMLDivElement>(null);
  const [initialCamera, setInitialCamera] = useState<(CameraFit & { bearing: number }) | null>(null);
  const routeRef = useRef(route);

  // Same 3D camera as GsrMap, but this map shares the screen with the bottom
  // strip, so its size isn't just the window's. Measure the real container
  // once, then build the map with the right camera already in place (see
  // computeInitialCamera) — later resizes are handled by ResizeRefitter.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect?.width || !rect.height) return;
      observer.disconnect();
      const route = routeRef.current;
      const bearing = currentBearing(route, rect.width, rect.height);
      setInitialCamera({ ...computeInitialCamera(route, rect.width, rect.height, bearing, INITIAL_PITCH), bearing });
    });
    observer.observe(el);
    return () => observer.disconnect();
    // The map is keyed by the active file, so this runs once per file; edits
    // to the route don't re-frame the camera.
  }, []);

  const fullRouteCoordinates = useMemo(
    () => decimate(route.points, FULL_ROUTE_MAX_POINTS).map(([lat, lon]): [number, number] => [lon, lat]),
    [route],
  );

  const selectionCoordinates = useMemo(
    () =>
      decimate(pointsInRange(route, startKm, endKm), FULL_ROUTE_MAX_POINTS).map(
        ([lat, lon]): [number, number] => [lon, lat],
      ),
    [route, startKm, endKm],
  );

  // Memoized: this component re-renders on every chart hover, and MapRoute
  // re-uploads its source whenever it's handed a new coordinates array.
  const spanLines = useMemo(
    () =>
      (importedSpans ?? []).flatMap((span, i) =>
        span.endKm - span.startKm < MIN_SPAN_KM
          ? []
          : [
              {
                id: span.id,
                color: CLIP_PALETTE[i % CLIP_PALETTE.length].hex,
                coordinates: decimate(pointsInRange(route, span.startKm, span.endKm), FULL_ROUTE_MAX_POINTS).map(
                  ([lat, lon]): [number, number] => [lon, lat],
                ),
              },
            ],
      ),
    [route, importedSpans],
  );

  const ghostLines = useMemo(
    () =>
      (ghostSpans ?? []).flatMap((g, i) =>
        g.endKm - g.startKm < MIN_SPAN_KM
          ? []
          : [
              {
                id: `ghost-${i}`,
                color: CLIP_PALETTE[g.sourceIndex % CLIP_PALETTE.length].hex,
                coordinates: decimate(pointsInRange(route, g.startKm, g.endKm), FULL_ROUTE_MAX_POINTS).map(
                  ([lat, lon]): [number, number] => [lon, lat],
                ),
              },
            ],
      ),
    [route, ghostSpans],
  );

  const otherLines = useMemo(
    () =>
      (otherFiles ?? []).flatMap((file) =>
        file.segments.map((seg, i) => ({
          id: `${file.id}-${i}`,
          color: file.color,
          coordinates: decimate(
            seg.map((p): [number, number] => [p.lat, p.lon]),
            FULL_ROUTE_MAX_POINTS,
          ).map(([lat, lon]): [number, number] => [lon, lat]),
        })),
      ),
    [otherFiles],
  );

  return (
    <div ref={containerRef} className="h-full w-full">
      {initialCamera && (
        <Map
          center={initialCamera.center}
          zoom={initialCamera.zoom}
          bearing={initialCamera.bearing}
          projection={{ type: "mercator" }}
          pitch={INITIAL_PITCH}
          maxPitch={85}
          attributionControl={false}
          styles={{ light: mapStyle, dark: mapStyle }}
        >
          {view.terrain && <TerrainLayer />}
          <ResizeRefitter route={route} />
          <MapAttribution />
          <MapControls
            showZoom
            showCompass
            showLocate
            showFullscreen
            bar
            className="max-sm:right-3 max-sm:bottom-[calc(var(--strip-h,0px)+6rem)] sm:right-6 sm:bottom-[calc(var(--chart-h,0px)+0.5rem)]"
          />
          <MapToolbar view={view} onViewChange={onViewChange} hasRoute filesPanel={filesPanel} />

          {otherLines.map((line) => (
            <MapRoute
              key={line.id}
              id={`file-${line.id}`}
              coordinates={line.coordinates}
              color={line.color}
              width={4}
              opacity={0.85}
              interactive={false}
            />
          ))}
          {/* Dark casing under the muted line keeps the full route legible over
              satellite imagery's widely varying colors/brightness. */}
          <MapRoute
            id="full-route-casing"
            coordinates={fullRouteCoordinates}
            color="#0f172a"
            width={spanLines.length > 0 ? 9 : 7}
            opacity={spanLines.length > 0 ? 0.9 : 0.5}
            interactive={false}
          />
          {!view.slope && (
            <MapRoute id="full-route" coordinates={fullRouteCoordinates} color="#ffffff" width={spanLines.length > 0 ? 5 : 3} opacity={spanLines.length > 0 ? 1 : 0.9} interactive={false} />
          )}
          {spanLines.length === 0 && (
            <MapRoute id="selection" coordinates={selectionCoordinates} color={PRIMARY_COLOR} width={6} interactive={false} />
          )}
          {/* Imported clips' converted spans, above the selection so they stay
              visible when the selection covers the same stretch. */}
          {spanLines.map((line) => (
            <MapRoute
              key={`casing-${line.id}`}
              id={`imported-casing-${line.id}`}
              coordinates={line.coordinates}
              color="#0f172a"
              width={10}
              opacity={0.9}
              interactive={false}
            />
          ))}
          {ghostLines.map((line) => (
            <MapRoute
              key={line.id}
              id={`imported-${line.id}`}
              coordinates={line.coordinates}
              color={line.color}
              width={5}
              opacity={0.45}
              interactive={false}
            />
          ))}
          {spanLines.map((line) => (
            <MapRoute
              key={line.id}
              id={`imported-${line.id}`}
              coordinates={line.coordinates}
              color={line.color}
              width={6}
              opacity={0.95}
              interactive={false}
            />
          ))}
          {/* One numbered pin where each import's effort ends on the route, and a
              callout for where the whole sequence lands. */}
          {(importedSpans ?? []).map((span, i) => {
            if (span.endKm - span.startKm < MIN_SPAN_KM) return null;
            const at = positionAtKm(route, span.endKm);
            if (!at) return null;
            const last = i === (importedSpans?.length ?? 0) - 1;
            return (
              <MapMarker key={span.id} longitude={at.lon} latitude={at.lat}>
                <MarkerContent>
                  <div className="relative">
                    <div
                      className="border-foreground flex size-6 items-center justify-center rounded-full border-2 text-xs font-bold text-black"
                      style={{ backgroundColor: CLIP_PALETTE[i % CLIP_PALETTE.length].hex }}
                    >
                      {i + 1}
                    </div>
                    {last && (
                      <div className="panel text-foreground pointer-events-none absolute top-8 left-1/2 flex -translate-x-1/2 items-baseline gap-2 px-3 py-1.5 whitespace-nowrap shadow-marker">
                        <span className="eyebrow text-muted-foreground text-2xs">All imports land at</span>
                        <span className="font-display text-lg leading-none font-bold tabular-nums">
                          {formatDistance(span.endKm, unit)}
                        </span>
                      </div>
                    )}
                  </div>
                </MarkerContent>
              </MapMarker>
            );
          })}
          <CameraController route={route} request={cameraRequest} selection={selectionCoordinates} />

          {/* Selection ends — white-ringed brand-color pins so the chosen
              section's start and end read clearly against the imagery. */}
          {selectionCoordinates.length > 1 &&
            [
              { key: "start", label: formatDistance(startKm, unit), coord: selectionCoordinates[0] },
              {
                key: "end",
                label: formatDistance(endKm, unit),
                coord: selectionCoordinates[selectionCoordinates.length - 1],
              },
            ].map((pin) => (
              <MapMarker key={pin.key} longitude={pin.coord[0]} latitude={pin.coord[1]}>
                <MarkerContent>
                  <div
                    className="size-4 rounded-full border-[3px] border-marker-ring shadow-marker"
                    style={{ backgroundColor: PRIMARY_COLOR }}
                  />
                </MarkerContent>
                <MarkerLabel>{pin.label}</MarkerLabel>
              </MapMarker>
            ))}

          {view.slope && <SlopeLayer route={route} />}
          {view.kmMarkers && <DistanceMarkers route={route} unit={unit} />}
          {edit && <EditLayer {...edit} />}

          {/* Mirrors the elevation chart's hover crosshair. */}
          {hoverPoint && (
            <MapMarker longitude={hoverPoint.lon} latitude={hoverPoint.lat}>
              <MarkerContent>
                <div className="size-3.5 rounded-full border-2 border-marker-ring bg-label shadow-marker" />
              </MarkerContent>
            </MapMarker>
          )}
        </Map>
      )}
    </div>
  );
}
