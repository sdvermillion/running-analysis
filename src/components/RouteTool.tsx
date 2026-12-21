"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import RouteToolMapLoader from "@/components/RouteToolMapLoader";
import RouteElevationSelector, { type RouteChartHandle } from "@/components/RouteElevationSelector";
import RouteSegmentStatsPanel from "@/components/RouteSegmentStatsPanel";
import ImportedRouteComparisonPanel from "@/components/ImportedRouteComparisonPanel";
import MobileStatsDrawer from "@/components/MobileStatsDrawer";
import RouteChartToolbar, { type Range } from "@/components/RouteChartToolbar";
import ImportRouteControl from "@/components/ImportRouteControl";
import ImportedRouteLayer from "@/components/ImportedRouteLayer";
import dynamic from "next/dynamic";
import FilesPanel from "@/components/FilesPanel";
import ToolPalette, { type ToolPaletteProps } from "@/components/ToolPalette";
import type { EditLayerProps, Tool } from "@/components/EditLayer";
import type { RoutingProfile } from "@/lib/routing/routing";
import { TOOL_KEYS } from "@/lib/shortcuts";
import { DEFAULT_VIEW, type MapViewSettings } from "@/lib/viewSettings";
import ReferenceEmptyState from "@/components/ReferenceEmptyState";
import type { CameraRequest } from "@/components/RouteToolMap";
import { computeSegmentStats } from "@/lib/routeSegmentStats";
import { importedSequenceSpans, type ImportedRoute } from "@/lib/importedRoute";
import { buildReferenceRoute, type ReferenceRoute } from "@/lib/referenceRoute";
import type { GpxFile } from "@/lib/doc/types";
import { initialWorkspace, workspaceReducer, type WorkspaceAction } from "@/lib/doc/workspace";
import { formatDistance, type Unit } from "@/lib/format";

// maplibre-gl is browser-only; the blank new-route map loads like the main one.
const DraftMapView = dynamic(() => import("@/components/DraftMapView"), {
  ssr: false,
  loading: () => <div className="bg-muted h-[100dvh] w-screen" />,
});

// Zoom step for the toolbar's +/− buttons.
const ZOOM_STEP = 1.6;

// Everything here is client-side and session-only: the open files and any
// imports live in memory, nothing is uploaded or persisted. The active file is
// the "reference route" the analysis tools work on, so there's an empty state
// until a GPX is opened.
export default function RouteTool() {
  const [ws, dispatch] = useReducer(workspaceReducer, initialWorkspace);
  const [unit, setUnit] = useState<Unit>("km");
  // Imports are independent of the reference's geometry (each carries its own
  // profile), so they survive switching the active file.
  const [importedRoutes, setImportedRoutes] = useState<ImportedRoute[]>([]);

  const [tool, setTool] = useState<Tool>("select");
  const [profile, setProfile] = useState<RoutingProfile>("hiking-mountain");
  const [status, setStatus] = useState<string | null>(null);
  const [view, setView] = useState<MapViewSettings>(DEFAULT_VIEW);
  // Tied to a file, so switching files drops the selection.
  const [waypointSel, setWaypointSel] = useState<{ fileId: string; index: number } | null>(null);

  const activeFile = ws.files.find((f) => f.id === ws.activeId) ?? null;
  // Rebuilt only when the geometry or name changes — a recolor or visibility
  // toggle keeps the route (and the workspace's selection/camera) as is.
  const segments = activeFile?.segments ?? null;
  const name = activeFile?.name ?? "";
  const route = useMemo(
    () => (segments ? buildReferenceRoute(name, segments.flat()) : null),
    [segments, name],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Escape") {
        setTool("select");
        setStatus(null);
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && TOOL_KEYS[e.key.toLowerCase()]) {
        setTool(TOOL_KEYS[e.key.toLowerCase()]);
        setStatus(null);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      dispatch({ type: e.shiftKey ? "redo" : "undo" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const selectedWaypoint = activeFile && waypointSel?.fileId === activeFile.id ? waypointSel.index : null;
  const setSelectedWaypoint = (index: number | null) =>
    setWaypointSel(index === null || !activeFile ? null : { fileId: activeFile.id, index });

  const palette = {
    tool,
    onToolChange: (next: Tool) => {
      setTool(next);
      setStatus(null);
    },
    profile,
    onProfileChange: setProfile,
    file: activeFile,
    selectedWaypoint,
    onSelectWaypoint: setSelectedWaypoint,
    status,
    dispatch,
  };
  const edit: EditLayerProps = {
    file: activeFile,
    fileCount: ws.files.length,
    tool,
    onToolChange: palette.onToolChange,
    profile,
    dispatch,
    selectedWaypoint,
    onSelectWaypoint: setSelectedWaypoint,
    onStatus: setStatus,
  };

  if (!activeFile || !route) {
    if (tool === "new") {
      return (
        <div className="relative">
          <DraftMapView {...edit} view={view} onViewChange={setView} />
          <ToolPalette {...palette} />
        </div>
      );
    }
    return (
      <ReferenceEmptyState
        onFiles={(files) => dispatch({ type: "add", files })}
        onNewRoute={() => palette.onToolChange("new")}
      />
    );
  }

  return (
    <RouteWorkspace
      // Fresh selection, chart view, camera and layer position per active file.
      key={activeFile.id}
      route={route}
      files={ws.files}
      activeId={activeFile.id}
      canUndo={ws.past.length > 0}
      canRedo={ws.future.length > 0}
      dispatch={dispatch}
      unit={unit}
      onUnitChange={setUnit}
      importedRoutes={importedRoutes}
      onImportedRoutesChange={setImportedRoutes}
      edit={edit}
      palette={palette}
      view={view}
      onViewChange={setView}
    />
  );
}

function RouteWorkspace({
  route,
  files,
  activeId,
  canUndo,
  canRedo,
  dispatch,
  unit,
  onUnitChange,
  importedRoutes,
  onImportedRoutesChange,
  edit,
  palette,
  view,
  onViewChange,
}: {
  route: ReferenceRoute;
  files: GpxFile[];
  activeId: string;
  canUndo: boolean;
  canRedo: boolean;
  dispatch: React.Dispatch<WorkspaceAction>;
  unit: Unit;
  onUnitChange: (next: Unit) => void;
  importedRoutes: ImportedRoute[];
  onImportedRoutesChange: React.Dispatch<React.SetStateAction<ImportedRoute[]>>;
  edit: EditLayerProps;
  palette: ToolPaletteProps;
  view: MapViewSettings;
  onViewChange: (next: MapViewSettings) => void;
}) {
  const totalKm = route.totalKm;
  const otherFiles = useMemo(() => files.filter((f) => f.id !== activeId && f.visible), [files, activeId]);
  const [range, setRange] = useState<Range>({ startKm: 0, endKm: totalKm });
  const [activityType, setActivityType] = useState<"run" | "walk">("run");
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const chartRef = useRef<RouteChartHandle>(null);
  // Imports sit end-to-end as clips on one "layer" track (placeImportedRoutes),
  // starting at layerOffsetKm on the reference route's km axis; reordering is
  // just reordering the importedRoutes array.
  const [layerOffsetKm, setLayerOffsetKm] = useState(0);
  const [importedView, setImportedView] = useState<Range>({ startKm: 0, endKm: totalKm });
  // Editing changes the route's length, which invalidates the selection and
  // chart view in km: go back to the whole route (adjusting state during
  // render, not in an effect, so no frame draws the stale range).
  const [seenTotalKm, setSeenTotalKm] = useState(totalKm);
  if (seenTotalKm !== totalKm) {
    setSeenTotalKm(totalKm);
    setRange({ startKm: 0, endKm: totalKm });
    setImportedView({ startKm: 0, endKm: totalKm });
  }
  useEffect(() => {
    chartRef.current?.reset();
  }, [totalKm]);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);

  const stats = useMemo(
    () => computeSegmentStats(route, range.startKm, range.endKm, activityType),
    [route, range.startKm, range.endKm, activityType],
  );

  // Where each import's effort lands on the reference route, from the layer's
  // starting point — recomputed as the layer is dragged so the highlight on
  // the reference chart follows it.
  const importedSpans = useMemo(
    () => importedSequenceSpans(route, importedRoutes, layerOffsetKm),
    [route, importedRoutes, layerOffsetKm],
  );

  const frame = (next: Range) => {
    chartRef.current?.showRange(next.startKm, next.endKm);
    setCameraRequest({ kind: "selection", id: Date.now() });
  };

  const onLayerOffsetChange = (next: number) => setLayerOffsetKm(Math.max(0, Math.min(totalKm, next)));
  const addImportedRoute = (imported: ImportedRoute) => onImportedRoutesChange((rs) => [...rs, imported]);
  const removeImportedRoute = (id: string) => onImportedRoutesChange((rs) => rs.filter((r) => r.id !== id));

  const comparison = <ImportedRouteComparisonPanel routes={importedRoutes} spans={importedSpans} unit={unit} />;
  const segmentStats = (
    <RouteSegmentStatsPanel
      stats={stats}
      activityType={activityType}
      onActivityTypeChange={setActivityType}
      unit={unit}
    />
  );

  return (
    // 100dvh (not h-screen/100vh) so a mobile browser's dynamic address-bar
    // chrome can't push the bottom strip past the visible, non-scrollable
    // (overflow-hidden) viewport.
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden">
      <div className="relative min-h-[45%] flex-1">
        <RouteToolMapLoader
          route={route}
          startKm={range.startKm}
          endKm={range.endKm}
          cameraRequest={cameraRequest}
          unit={unit}
          hoverKm={hoverKm}
          importedSpans={importedSpans}
          otherFiles={otherFiles}
          edit={edit}
          view={view}
          onViewChange={onViewChange}
        />
        <ToolPalette {...palette} />
        <FilesPanel files={files} activeId={activeId} canUndo={canUndo} canRedo={canRedo} dispatch={dispatch} />

        {/* Anchored inside the map's own box (not by a hardcoded offset) so
            it always opens from the exact seam with the strip below,
            whatever that strip's content-driven height turns out to be. */}
        <MobileStatsDrawer
          label={importedRoutes.length > 0 ? "imported routes" : "selected section"}
          peek={
            importedRoutes.length > 0 ? (
              `${importedRoutes.length} imported route${importedRoutes.length === 1 ? "" : "s"} compared`
            ) : (
              <>
                {formatDistance(stats.rawDistanceKm, unit)} selected{" "}
                <span className="text-muted-foreground font-normal">
                  · feels like {formatDistance(stats.effectiveFlatDistanceKm, unit)} flat
                </span>
              </>
            )
          }
        >
          {importedRoutes.length > 0 ? comparison : segmentStats}
        </MobileStatsDrawer>
      </div>
      {/* Phones: map → chart (the main control), sized to its own (fixed,
          non-interactive) content instead of a dvh fraction — any slack goes
          to the map above rather than sitting empty below the imported-route
          track. The stats panel lives in the map's overlay sheet, not stacked
          here.
          max-h-[55%] + overflow-y-auto is a fallback for short phones where
          that content doesn't fit in the 55% left over after the map's own
          min-h-[45%] — it scrolls instead of the map shrinking further or
          this getting clipped by the outer overflow-hidden.
          sm+: stats beside the chart in a fixed-height strip. */}
      <div className="bg-card text-card-foreground flex max-h-[55%] flex-col overflow-y-auto border-t sm:h-[320px] sm:max-h-none sm:flex-row sm:overflow-visible">
        <div className="hidden sm:order-1 sm:flex sm:w-80 sm:shrink-0 sm:flex-col sm:overflow-y-auto sm:border-r">
          {importedRoutes.length > 0 ? comparison : segmentStats}
        </div>
        <div className="flex min-w-0 flex-1 flex-col sm:order-2 sm:overflow-visible">
          <RouteChartToolbar
            range={range}
            totalKm={totalKm}
            unit={unit}
            onUnitChange={onUnitChange}
            onRangeChange={setRange}
            onZoomIn={() => chartRef.current?.zoomBy(1 / ZOOM_STEP)}
            onZoomOut={() => chartRef.current?.zoomBy(ZOOM_STEP)}
            onFitSelection={() => frame(range)}
            onReset={() => {
              setRange({ startKm: 0, endKm: totalKm });
              chartRef.current?.reset();
              setCameraRequest({ kind: "route", id: Date.now() });
            }}
            importControl={
              <>
                <ImportRouteControl
                  imported={importedRoutes}
                  unit={unit}
                  onAdd={addImportedRoute}
                  onRemove={removeImportedRoute}
                  onReorder={onImportedRoutesChange}
                />
              </>
            }
          />
          <RouteElevationSelector
            ref={chartRef}
            route={route}
            className="h-40 w-full py-3 sm:h-auto sm:min-h-0 sm:flex-1"
            startKm={range.startKm}
            endKm={range.endKm}
            totalKm={totalKm}
            onRangeChange={setRange}
            unit={unit}
            onHoverKm={setHoverKm}
            onViewChange={setImportedView}
            importedSpans={importedSpans}
          />
          {/* Same height budget as the reference chart above (h-40 / sm:flex-1)
              so the two tracks read as equal layers, editing-software style. */}
          <div className="flex h-40 flex-col gap-1 border-t py-1.5 sm:h-auto sm:min-h-14 sm:flex-1">
            <ImportedRouteLayer
              view={importedView}
              routes={importedRoutes}
              layerOffsetKm={layerOffsetKm}
              onLayerOffsetChange={onLayerOffsetChange}
              className="min-h-0 flex-1"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
