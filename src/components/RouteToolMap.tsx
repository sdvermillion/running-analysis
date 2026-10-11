"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as MapLibreGL from "maplibre-gl";
import { Map, MapControls, MapMarker, MarkerContent, MarkerLabel, MapRoute, useMap } from "@/components/ui/map";
import { MapAttribution, ResizeRefitter, TerrainLayer } from "@/components/MapLayers";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { decimate, pointsInRange, positionAtKm } from "@/lib/routeGeometry";
import { formatDistance, type Unit } from "@/lib/format";
import { CLIP_PALETTE } from "@/lib/clipPalette";
import type { ImportedRouteSpan } from "@/lib/importedRoute";
import { SATELLITE_STYLE } from "@/lib/mapStyles";
import { computeInitialCamera, currentBearing, INITIAL_PITCH, type CameraFit } from "@/lib/routeCamera";

// MapRoute's `color` is a literal paint value, not a Tailwind class, so it
// can't reference the --primary CSS variable directly.
const PRIMARY_COLOR = "#e34234";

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
  useEffect(() => {
    selectionRef.current = selection;
  });

  useEffect(() => {
    if (!map || !isLoaded || !request) return;
    const bearing = map.getBearing();
    const pitch = map.getPitch();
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
  }, [map, isLoaded, request, route]);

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
}: RouteToolMapProps) {
  const hoverPoint = hoverKm === null ? null : positionAtKm(route, hoverKm);
  const containerRef = useRef<HTMLDivElement>(null);
  const [initialCamera, setInitialCamera] = useState<(CameraFit & { bearing: number }) | null>(null);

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
      const bearing = currentBearing(route, rect.width, rect.height);
      setInitialCamera({ ...computeInitialCamera(route, rect.width, rect.height, bearing, INITIAL_PITCH), bearing });
    });
    observer.observe(el);
    return () => observer.disconnect();
    // The map is keyed by route, so this runs once per reference route.
  }, [route]);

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
          styles={{ light: SATELLITE_STYLE, dark: SATELLITE_STYLE }}
        >
          <TerrainLayer />
          <ResizeRefitter route={route} />
          <MapAttribution />
          <MapControls showZoom showCompass showFullscreen />

          {/* Dark casing under the muted line keeps the full route legible over
              satellite imagery's widely varying colors/brightness. */}
          <MapRoute id="full-route-casing" coordinates={fullRouteCoordinates} color="#0f172a" width={7} opacity={0.5} />
          <MapRoute id="full-route" coordinates={fullRouteCoordinates} color="#e2e8f0" width={3} opacity={0.9} />
          <MapRoute id="selection" coordinates={selectionCoordinates} color={PRIMARY_COLOR} width={6} interactive={false} />
          {/* Imported clips' converted spans, above the selection so they stay
              visible when the selection covers the same stretch. */}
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
                    className="size-4 rounded-full border-[3px] border-white shadow-md"
                    style={{ backgroundColor: PRIMARY_COLOR }}
                  />
                </MarkerContent>
                <MarkerLabel>{pin.label}</MarkerLabel>
              </MapMarker>
            ))}

          {/* Mirrors the elevation chart's hover crosshair. */}
          {hoverPoint && (
            <MapMarker longitude={hoverPoint.lon} latitude={hoverPoint.lat}>
              <MarkerContent>
                <div className="size-3.5 rounded-full border-2 border-white bg-slate-900 shadow-md" />
              </MarkerContent>
            </MapMarker>
          )}
        </Map>
      )}
    </div>
  );
}
