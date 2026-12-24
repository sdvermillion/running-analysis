"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type * as MapLibreGL from "maplibre-gl";
import { MapMarker, MarkerContent, MarkerLabel, useMap } from "@/components/ui/map";
import WaypointIcon from "@/components/WaypointIcon";
import { appendLeg, initTrack, insertAnchor, nearestOnLine, removeAnchor, replaceAnchor } from "@/lib/doc/edit";
import { locateOnFile, splitFile } from "@/lib/doc/slice";
import type { GpxFile } from "@/lib/doc/types";
import { FILE_COLORS, type WorkspaceAction } from "@/lib/doc/workspace";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import { brouterProvider } from "@/lib/routing/brouter";
import { fallbackMessage, routeLeg, type LatLon, type RoutingFailure, type RoutingProfile } from "@/lib/routing/routing";

export type Tool = "select" | "draw" | "new" | "waypoint" | "split";

export interface EditLayerProps {
  // The active file (null in the new-route view, before one exists).
  file: GpxFile | null;
  fileCount: number;
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  profile: RoutingProfile;
  dispatch: React.Dispatch<WorkspaceAction>;
  selectedWaypoint: number | null;
  onSelectWaypoint: (index: number | null) => void;
  onStatus: (message: string | null) => void;
}

// Pixels around the line within which a click in Select mode adds an anchor.
const LINE_HIT_PX = 10;

// What happened while routing one edit. An edit can route several legs; the
// message is set once, when it finishes, so a later leg that routes fine can't
// hide an earlier one that fell back.
interface RouteOutcome {
  failure?: RoutingFailure;
}

const ringed = "rounded-full border-2 border-marker-ring shadow-marker";

// All the map-side editing for the active file: placing/dragging/deleting
// anchors, routed legs, the new-route flow and waypoints. Pure geometry lives
// in lib/doc/edit.ts; this component only turns gestures into those calls.
export default function EditLayer({
  file,
  fileCount,
  tool,
  onToolChange,
  profile,
  dispatch,
  selectedWaypoint,
  onSelectWaypoint,
  onStatus,
}: EditLayerProps) {
  const { map } = useMap();
  // First point of a route being started with the New route tool. A ref too, so
  // the click handler never reads a stale value or double-fires on a fast second click.
  const [draft, setDraft] = useState<LatLon | null>(null);
  const draftRef = useRef<LatLon | null>(null);
  const updateDraft = useCallback((d: LatLon | null) => {
    draftRef.current = d;
    setDraft(d);
  }, []);

  // Latest props for async work, committed synchronously (flushSync below) so a
  // queued operation always starts from the previous one's result.
  const latest = useRef({ file, profile, fileCount, tool });
  useLayoutEffect(() => {
    latest.current = { file, profile, fileCount, tool };
  });

  // Edits run one at a time: routing is async, and clicking quickly must not
  // let a later leg start from a stale end point.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const enqueue = useCallback(
    (op: () => Promise<void>) => {
      queue.current = queue.current.then(op).catch(() => onStatus("Something went wrong with that edit."));
    },
    [onStatus],
  );

  const editable = !!file && file.segments.length === 1;
  const track = useMemo(
    () => (file && file.segments.length === 1 ? initTrack(file.segments[0], file.anchors) : null),
    [file],
  );

  const commitGeometry = useCallback(
    (id: string, points: GpxPoint[], anchors: number[]) => {
      flushSync(() => dispatch({ type: "setGeometry", id, points, anchors }));
    },
    [dispatch],
  );

  const route = useCallback(
    async (from: LatLon, to: LatLon, outcome: RouteOutcome) => {
      const leg = await routeLeg(from, to, latest.current.profile, brouterProvider);
      outcome.failure ??= leg.failure;
      return leg.points;
    },
    [],
  );

  const report = useCallback(
    (outcome: RouteOutcome) => onStatus(outcome.failure ? fallbackMessage(outcome.failure) : null),
    [onStatus],
  );

  const currentTrack = () => {
    const f = latest.current.file;
    return f && f.segments.length === 1 ? { f, tr: initTrack(f.segments[0], f.anchors) } : null;
  };

  const appendAnchor = useCallback(
    (at: LatLon) =>
      enqueue(async () => {
        const cur = currentTrack();
        if (!cur) return;
        const from = cur.tr.points[cur.tr.points.length - 1];
        const outcome: RouteOutcome = {};
        const leg = await route(from, at, outcome);
        const next = appendLeg(cur.tr, leg);
        commitGeometry(cur.f.id, next.points, next.anchors);
        report(outcome);
      }),
    [enqueue, route, commitGeometry, report],
  );

  const createRoute = useCallback(
    (from: LatLon, to: LatLon) =>
      enqueue(async () => {
        const outcome: RouteOutcome = {};
        const points = await route(from, to, outcome);
        const id = crypto.randomUUID();
        dispatch({
          type: "add",
          files: [
            {
              id,
              name: `New route ${latest.current.fileCount + 1}`,
              color: FILE_COLORS[latest.current.fileCount % FILE_COLORS.length],
              visible: true,
              segments: [points],
              anchors: [0, points.length - 1],
              waypoints: [],
            },
          ],
        });
        updateDraft(null);
        // Switching tool clears the status, so report after it.
        onToolChange("draw");
        report(outcome);
      }),
    [enqueue, route, report, dispatch, onToolChange, updateDraft],
  );

  const moveAnchor = useCallback(
    (k: number, to: LatLon) =>
      enqueue(async () => {
        const cur = currentTrack();
        if (!cur) return;
        const { points, anchors } = cur.tr;
        const last = anchors.length - 1;
        let at: GpxPoint = { lat: to.lat, lon: to.lon, elevationM: null };
        let before: GpxPoint[] | null = null;
        let after: GpxPoint[] | null = null;
        const outcome: RouteOutcome = {};
        if (k > 0) {
          before = await route(points[anchors[k - 1]], to, outcome);
          at = before[before.length - 1];
        }
        if (k < last) {
          after = await route(at, points[anchors[k + 1]], outcome);
          if (k === 0) at = after[0];
        }
        const next = replaceAnchor(cur.tr, k, { before, after, at });
        commitGeometry(cur.f.id, next.points, next.anchors);
        report(outcome);
      }),
    [enqueue, route, commitGeometry, report],
  );

  const deleteAnchor = useCallback(
    (k: number) =>
      enqueue(async () => {
        const cur = currentTrack();
        if (!cur) return;
        const { points, anchors } = cur.tr;
        if (anchors.length <= 2) {
          onStatus("A route needs at least two points.");
          return;
        }
        const outcome: RouteOutcome = {};
        const bridge =
          k > 0 && k < anchors.length - 1
            ? await route(points[anchors[k - 1]], points[anchors[k + 1]], outcome)
            : null;
        const next = removeAnchor(cur.tr, k, bridge);
        commitGeometry(cur.f.id, next.points, next.anchors);
        report(outcome);
      }),
    [enqueue, route, commitGeometry, report, onStatus],
  );

  // Map clicks, per tool.
  useEffect(() => {
    if (!map) return;
    const onClick = (e: MapLibreGL.MapMouseEvent) => {
      // Clicks on our own markers also bubble to the map.
      if ((e.originalEvent.target as HTMLElement | null)?.closest("[data-edit-marker]")) return;
      const at = { lat: e.lngLat.lat, lon: e.lngLat.lng };
      const { file: f, tool: t } = latest.current;
      const metersPerPx = (156543.03 * Math.cos((at.lat * Math.PI) / 180)) / 2 ** map.getZoom();
      if (t === "draw") {
        if (f && f.segments.length === 1) appendAnchor(at);
      } else if (t === "new") {
        const d = draftRef.current;
        if (d) {
          draftRef.current = null;
          createRoute(d, at);
        } else {
          updateDraft(at);
        }
      } else if (t === "waypoint") {
        if (!f) return;
        dispatch({
          type: "addWaypoint",
          id: f.id,
          waypoint: { ...at, elevationM: null, name: `Waypoint ${f.waypoints.length + 1}` },
        });
        onSelectWaypoint(f.waypoints.length);
      } else if (t === "split") {
        if (!f) return;
        const hit = locateOnFile(f, at.lat, at.lon);
        if (!hit || hit.distanceM > LINE_HIT_PX * metersPerPx) {
          onStatus("Click on the route line to split it there.");
          return;
        }
        const ids: [string, string] = [crypto.randomUUID(), crypto.randomUUID()];
        if (!splitFile(f, hit.km, ids)) {
          onStatus("Pick a point away from either end of the route.");
          return;
        }
        dispatch({ type: "split", id: f.id, atKm: hit.km, ids });
        onToolChange("select");
        onStatus(null);
      } else if (f && f.segments.length === 1) {
        // Select: a click on the line adds an anchor there.
        const tr = initTrack(f.segments[0], f.anchors);
        const hit = nearestOnLine(tr.points, at.lat, at.lon);
        if (hit && hit.distanceM <= LINE_HIT_PX * metersPerPx) {
          const next = insertAnchor(tr, hit.index, hit.point);
          dispatch({ type: "setGeometry", id: f.id, points: next.points, anchors: next.anchors });
        } else {
          onSelectWaypoint(null);
        }
      }
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [map, appendAnchor, createRoute, updateDraft, dispatch, onSelectWaypoint, onToolChange, onStatus]);

  // Crosshair while placing things, and no double-click zoom in between clicks.
  useEffect(() => {
    if (!map) return;
    const placing = tool !== "select";
    map.getCanvas().style.cursor = placing ? "crosshair" : "";
    if (placing) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    return () => {
      map.getCanvas().style.cursor = "";
      map.doubleClickZoom.enable();
    };
  }, [map, tool]);

  // Leaving the new-route flow drops a half-placed start point.
  useEffect(() => {
    if (tool !== "new") return;
    return () => updateDraft(null);
  }, [tool, updateDraft]);

  const anchorsToShow = editable && track ? track.anchors : [];

  return (
    <>
      {draft && (
        <MapMarker longitude={draft.lon} latitude={draft.lat}>
          <MarkerContent>
            <div data-edit-marker className={`${ringed} size-4 bg-route-start`} />
          </MarkerContent>
        </MapMarker>
      )}

      {file &&
        track &&
        anchorsToShow.map((a, k) => {
          const p = track.points[a];
          const end = k === 0 ? "bg-route-start" : k === anchorsToShow.length - 1 ? "bg-route-end" : "bg-marker-ring";
          return (
            <MapMarker
              key={`${file.id}-${k}`}
              longitude={p.lon}
              latitude={p.lat}
              draggable={tool === "select" || tool === "draw"}
              onDragEnd={(ll) => moveAnchor(k, { lat: ll.lat, lon: ll.lng })}
            >
              <MarkerContent>
                <div
                  data-edit-marker
                  title="Drag to move · right-click to delete"
                  className={`${ringed} size-3.5 ${end} ${end === "bg-marker-ring" ? "border-label" : ""}`}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    deleteAnchor(k);
                  }}
                />
              </MarkerContent>
            </MapMarker>
          );
        })}

      {file?.waypoints.map((w, i) => (
        <MapMarker
          key={`${file.id}-w${i}`}
          longitude={w.lon}
          latitude={w.lat}
          draggable
          onDragEnd={(ll) =>
            dispatch({ type: "updateWaypoint", id: file.id, index: i, patch: { lat: ll.lat, lon: ll.lng } })
          }
          onClick={() => onSelectWaypoint(i)}
        >
          <MarkerContent>
            <div
              data-edit-marker
              title="Drag to move · right-click to delete"
              className={`${ringed} flex size-6 items-center justify-center [&_svg]:size-3.5 ${
                selectedWaypoint === i ? "bg-primary text-primary-foreground" : "bg-waypoint text-black"
              }`}
              onContextMenu={(e) => {
                e.preventDefault();
                dispatch({ type: "removeWaypoint", id: file.id, index: i });
                onSelectWaypoint(null);
              }}
            >
              <WaypointIcon sym={w.sym} />
            </div>
          </MarkerContent>
          {w.name && <MarkerLabel className="text-label-foreground [text-shadow:0_1px_2px_var(--label-shadow)]">{w.name}</MarkerLabel>}
        </MapMarker>
      ))}
    </>
  );
}
