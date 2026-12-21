import * as MapLibreGL from "maplibre-gl";
import { decimate } from "@/lib/routeGeometry";
import type { ReferenceRoute } from "@/lib/referenceRoute";

// Camera framing for the 3D (pitched, terrain) route map: fits the whole
// reference route to the viewport, on a throwaway map so the real one can be
// constructed with the right camera already in place.

// Initial compass bearing (degrees clockwise from north) of the great-circle
// path from one point to another.
function initialBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaLambda = toRad(lon2 - lon1);
  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

// Map bearing that puts the start->finish direction pointing straight up the
// screen. Used only in portrait ("mobile") layouts.
function routeBearing(route: ReferenceRoute): number {
  const [startLat, startLon] = route.points[0];
  const [endLat, endLon] = route.points[route.points.length - 1];
  return initialBearing(startLat, startLon, endLat, endLon);
}

export function currentBearing(route: ReferenceRoute, width: number, height: number) {
  return height > width ? routeBearing(route) : 0;
}

export const INITIAL_PITCH = 60;

const FIT_PADDING_PX = 48;
// The fit projects every point on each of ~20 search iterations; a few hundred
// evenly strided points trace the same footprint without projecting every GPS ping.
const FIT_SAMPLE_POINTS = 400;
// Small buffer subtracted from the found zoom so the re-centering pass below
// (which shifts the on-screen anchor slightly) can't push anything past the
// edge it was just fit against.
const FIT_ZOOM_SAFETY_MARGIN = 0.05;

export type CameraFit = { center: [number, number]; zoom: number };

function routeCenter(route: ReferenceRoute): [number, number] {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lat, lon] of route.points) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  return [(minLon + maxLon) / 2, (minLat + maxLat) / 2];
}

// Binary-searches the zoom that keeps every sampled route point's *projected*
// screen position within the padded viewport, then re-centers on the
// resulting on-screen extent. Works against any MapLibre map instance (a
// live, visible one or an off-screen scratch one — see computeInitialCamera).
//
// This can't use MapLibre's built-in fitBounds: that fits the route's
// axis-aligned lat/lon bounding *box*, not the route itself. With the map
// pitched, the box's near (south) edge gets perspective-magnified well
// beyond what the flat box math predicts, and rotated for portrait the box's
// corners sprawl out well past the route's actual footprint. Measuring real
// projected positions accounts for the actual pitch/bearing perspective.
export function fitCameraToRoute(
  map: MapLibreGL.Map,
  route: ReferenceRoute,
  bearing: number,
  pitch: number,
  containerWidth: number,
  containerHeight: number,
): CameraFit {
  const center = routeCenter(route);
  const samples = decimate(route.points, FIT_SAMPLE_POINTS).map(([lat, lon]): [number, number] => [lon, lat]);

  function measureSpread(zoom: number) {
    map.jumpTo({ center, zoom, bearing, pitch });
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of samples) {
      const { x, y } = map.project(point);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, maxX, minY, maxY };
  }

  const targetW = Math.max(containerWidth - FIT_PADDING_PX * 2, 1);
  const targetH = Math.max(containerHeight - FIT_PADDING_PX * 2, 1);

  let lo = map.getMinZoom();
  let hi = map.getMaxZoom();
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    const { minX, maxX, minY, maxY } = measureSpread(mid);
    if (maxX - minX <= targetW && maxY - minY <= targetH) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const fitZoom = Math.max(map.getMinZoom(), lo - FIT_ZOOM_SAFETY_MARGIN);
  const { minX, maxX, minY, maxY } = measureSpread(fitZoom);
  const recenter = map.unproject([(minX + maxX) / 2, (minY + maxY) / 2]);
  return { center: [recenter.lng, recenter.lat], zoom: fitZoom };
}

const BLANK_STYLE: MapLibreGL.StyleSpecification = { version: 8, sources: {}, layers: [] };

// Runs the same fit against a throwaway, invisible MapLibre map so the real
// map can be *constructed* with the correct camera already in place, instead
// of starting at a placeholder view, downloading tiles for it, and then
// jump-cutting to the real position once those wasted tiles have loaded.
export function computeInitialCamera(
  route: ReferenceRoute,
  width: number,
  height: number,
  bearing: number,
  pitch: number,
): CameraFit {
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.top = "0";
  container.style.left = "0";
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;
  container.style.opacity = "0";
  container.style.pointerEvents = "none";
  container.style.zIndex = "-1";
  document.body.appendChild(container);

  const scratchMap = new MapLibreGL.Map({
    container,
    style: BLANK_STYLE,
    center: routeCenter(route),
    zoom: 0,
    bearing,
    pitch,
    interactive: false,
    attributionControl: false,
    trackResize: false,
  });

  const fit = fitCameraToRoute(scratchMap, route, bearing, pitch, width, height);

  scratchMap.remove();
  container.remove();

  return fit;
}
