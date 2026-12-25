"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import RouteToolMapLoader from "@/components/RouteToolMapLoader";
import RouteElevationSelector, { type RouteChartHandle } from "@/components/RouteElevationSelector";
import RouteSegmentStatsPanel from "@/components/RouteSegmentStatsPanel";
import ImportedRouteComparisonPanel from "@/components/ImportedRouteComparisonPanel";
import ShareMenu from "@/components/ShareMenu";
import MobileStatsDrawer from "@/components/MobileStatsDrawer";
import RouteChartToolbar, { type Range } from "@/components/RouteChartToolbar";
import LockupPanel from "@/components/LockupPanel";
import ImportRouteControl from "@/components/ImportRouteControl";
import ImportedRouteLayer from "@/components/ImportedRouteLayer";
import dynamic from "next/dynamic";
import FilesPanel, { FilesPanelBody } from "@/components/FilesPanel";
import ToolPalette, { type ToolPaletteProps } from "@/components/ToolPalette";
import type { EditLayerProps, Tool } from "@/components/EditLayer";
import type { RoutingProfile } from "@/lib/routing/routing";
import { TOOL_KEYS } from "@/lib/shortcuts";
import { DEFAULT_VIEW, type MapViewSettings } from "@/lib/viewSettings";
import ReferenceEmptyState from "@/components/ReferenceEmptyState";
import type { CameraRequest } from "@/components/RouteToolMap";
import { computeSegmentStats } from "@/lib/routeSegmentStats";
import EqualEffortControl from "@/components/EqualEffortControl";
import {
  cascadeGhosts,
  equalEffortRoutes,
  findEfficiencyOffset,
  importedRouteTotalKm,
  importedSequenceSpans,
  renameImportedRoute,
  splitPoints,
  type ImportedRoute,
} from "@/lib/importedRoute";
import { cn } from "@/lib/utils";
import { buildReferenceRoute, type ReferenceRoute } from "@/lib/referenceRoute";
import type { GpxFile } from "@/lib/doc/types";
import { useRestoreWorkspace } from "@/components/useRestoreWorkspace";
import { useWorkspaceAutosave } from "@/components/useWorkspaceAutosave";
import { useExternalRoutes } from "@/components/useExternalRoutes";
import { X } from "lucide-react";
import { initialWorkspace, workspaceReducer, type WorkspaceAction } from "@/lib/doc/workspace";
import { formatDistance, type Unit } from "@/lib/format";
import type { ShareSnapshot } from "@/lib/share/snapshot";

// maplibre-gl is browser-only; the blank new-route map loads like the main one.
const DraftMapView = dynamic(() => import("@/components/DraftMapView"), {
  ssr: false,
  loading: () => <div className="bg-muted h-[100dvh] w-screen" />,
});

const SLOPE_LEGEND = [
  { label: "0–3%", swatch: "bg-slope-1" },
  { label: "3–6%", swatch: "bg-slope-2" },
  { label: "6–9%", swatch: "bg-slope-3" },
  { label: "9%+", swatch: "bg-slope-4" },
];

// Zoom step for the toolbar's +/− buttons.
const ZOOM_STEP = 1.6;

// Everything here is client-side: nothing is uploaded. The open files are
// autosaved to IndexedDB in this browser, imports included. The
// active file is the "reference route" the analysis tools work on, so there's
// an empty state until a GPX is opened.
export default function RouteTool({ share }: { share?: ShareSnapshot } = {}) {
  const [ws, dispatch] = useReducer(workspaceReducer, initialWorkspace);
  const [unit, setUnit] = useState<Unit>("km");
  // Imports are independent of the reference's geometry (each carries its own
  // profile), so they survive switching the active file.
  const [importedRoutes, setImportedRoutes] = useState<ImportedRoute[]>([]);
  const restored = useRestoreWorkspace(dispatch, setImportedRoutes);
  // Where a share link's imports start on its route; read once by RouteWorkspace.
  const [sharedOffsetKm, setSharedOffsetKm] = useState(0);
  const external = useExternalRoutes(dispatch, setImportedRoutes, restored, share, setSharedOffsetKm);
  const saveNotice = (
    <>
      {useWorkspaceAutosave(ws, importedRoutes, restored)}
      {external.error && (
        <div
          role="status"
          className="panel animate-in fade-in-0 fixed top-[calc(max(0.75rem,env(safe-area-inset-top))+7rem)] right-16 left-[4.5rem] z-20 flex items-start gap-2 p-3 text-xs sm:top-24 sm:right-auto sm:left-[408px] sm:w-[360px]"
        >
          <p className="text-destructive min-w-0 flex-1">{external.error}</p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={external.dismissError}
            className="text-muted-foreground hover:text-foreground -m-2 grid size-11 shrink-0 place-items-center sm:size-8"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </>
  );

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
    onDismissStatus: () => setStatus(null),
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

  // Until the saved workspace has been read, show a blank map-colored screen
  // rather than flashing the empty state.
  if (!restored || external.loading) return <div className="bg-muted h-[100dvh] w-screen" />;

  if (!activeFile || !route) {
    if (tool === "new") {
      return (
        <div className="relative">
          <DraftMapView {...edit} view={view} onViewChange={setView} />
          <ToolPalette {...palette} />
          {saveNotice}
        </div>
      );
    }
    return (
      <>
        <ReferenceEmptyState
          onFiles={(files) => dispatch({ type: "add", files })}
          onNewRoute={() => palette.onToolChange("new")}
        />
        {saveNotice}
      </>
    );
  }

  return (
    <>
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
        initialLayerOffsetKm={sharedOffsetKm}
        edit={edit}
        palette={palette}
        view={view}
        onViewChange={setView}
      />
      {saveNotice}
    </>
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
  initialLayerOffsetKm,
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
  initialLayerOffsetKm: number;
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
  // Phones: one swipe axis drives the whole bottom stack. 0 = elevation strip
  // hidden (just its handle), 1 = strip shown + stats peeking, 2 = stats open.
  const [level, setLevel] = useState<0 | 1 | 2>(1);
  const stepLevel = (d: 1 | -1) => setLevel((l) => Math.max(0, Math.min(2, l + d)) as 0 | 1 | 2);
  const chartHidden = level === 0;
  // The strip overlays the map on phones (so hiding it never resizes the map);
  // publish its height so the stats sheet and map controls can sit above it.
  const rootRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    const strip = stripRef.current;
    if (!root || !strip) return;
    const ro = new ResizeObserver(() => root.style.setProperty("--strip-h", `${strip.getBoundingClientRect().height}px`));
    ro.observe(strip);
    return () => ro.disconnect();
  }, []);
  // Imports sit end-to-end as clips on one "layer" track (placeImportedRoutes),
  // starting at layerOffsetKm on the reference route's km axis; reordering is
  // just reordering the importedRoutes array.
  const [layerOffsetKm, setLayerOffsetKm] = useState(() => Math.min(initialLayerOffsetKm, totalKm));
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

  // The cascade (muted repeats of the imports until the route is full) is a
  // view over the imports, not extra entries in the list.
  const [cascadeOn, setCascadeOn] = useState(false);
  const cascade = useMemo(
    () => (cascadeOn ? cascadeGhosts(route, importedRoutes, layerOffsetKm) : { ghosts: [], sets: 0 }),
    [cascadeOn, route, importedRoutes, layerOffsetKm],
  );
  const ghostSpans = useMemo(
    () => cascade.ghosts.map((g) => ({ startKm: g.refStartKm, endKm: g.refEndKm, sourceIndex: g.sourceIndex })),
    [cascade],
  );
  const [notice, setNotice] = useState<string | null>(null);
  const splitKms = useMemo(() => splitPoints(importedSpans, totalKm), [importedSpans, totalKm]);

  const frame = (next: Range) => {
    chartRef.current?.showRange(next.startKm, next.endKm);
    setCameraRequest({ kind: "selection", id: Date.now() });
  };

  const onLayerOffsetChange = (next: number) => setLayerOffsetKm(Math.max(0, Math.min(totalKm, next)));
  const addImportedRoute = (imported: ImportedRoute) => onImportedRoutesChange((rs) => [...rs, imported]);
  const removeImportedRoute = (id: string) => onImportedRoutesChange((rs) => rs.filter((r) => r.id !== id));
  const renameImportedRoutes = (id: string, name: string) =>
    onImportedRoutesChange((rs) => renameImportedRoute(rs, id, name));

  const findEfficiency = (kind: "highest" | "lowest") => {
    const km = findEfficiencyOffset(route, importedRoutes, kind);
    if (km === null) {
      setNotice("These imports take more effort than this route, so they can't be positioned on it.");
      return;
    }
    setNotice(null);
    onLayerOffsetChange(km);
  };
  const createEqualEffort = (count: number, type: "run" | "walk") => {
    setNotice(null);
    setLayerOffsetKm(0);
    onImportedRoutesChange(equalEffortRoutes(route, count, type));
  };
  const splitAtImports = () =>
    dispatch({
      type: "splitMany",
      id: activeId,
      atKms: splitKms,
      ids: Array.from({ length: splitKms.length + 1 }, () => crypto.randomUUID()),
    });

  const hasImports = importedRoutes.length > 0;
  const activeFile = files.find((f) => f.id === activeId);
  const comparison = activeFile && (
    <ImportedRouteComparisonPanel
      reference={route}
      file={activeFile}
      layerOffsetKm={layerOffsetKm}
      routes={importedRoutes}
      spans={importedSpans}
      unit={unit}
      onRemove={removeImportedRoute}
      onRename={renameImportedRoutes}
      onReorder={onImportedRoutesChange}
      cascadeOn={cascadeOn}
      cascadeSets={cascade.sets}
      onCascadeToggle={() => setCascadeOn((on) => !on)}
      onFindEfficiency={findEfficiency}
      canSplit={splitKms.length > 0}
      onSplitAtImports={splitAtImports}
      activityType={activityType}
      onCreateEqualEffort={createEqualEffort}
      notice={notice}
    />
  );
  const segmentStats = (
    <RouteSegmentStatsPanel
      shareMenu={
        activeFile && (
          <ShareMenu
            file={activeFile}
            reference={route}
            routes={importedRoutes}
            spans={importedSpans}
            unit={unit}
            layerOffsetKm={layerOffsetKm}
          />
        )
      }
      stats={stats}
      activityType={activityType}
      onActivityTypeChange={setActivityType}
      unit={unit}
      range={range}
      totalKm={totalKm}
      onRangeChange={setRange}
    />
  );
  const importControl = (
    <div className="flex flex-col gap-2">
      <ImportRouteControl
        referenceName={route.name}
        unit={unit}
        onAdd={addImportedRoute}
      />
      {!hasImports && (
        <EqualEffortControl
          variant="button"
          referenceName={route.name}
          defaultActivityType={activityType}
          replacesImports={false}
          onCreate={createEqualEffort}
        />
      )}
    </div>
  );
  const filesProps = { files, activeId, canUndo, canRedo, dispatch, totalKm, unit, importControl };

  return (
    // 100dvh (not h-screen/100vh) so a mobile browser's dynamic address-bar
    // chrome can't push the bottom strip past the visible, non-scrollable
    // (overflow-hidden) viewport. From sm up the map fills the whole screen and
    // every panel floats over it; --chart-h is how much of the bottom the
    // elevation card covers, so map controls and attribution sit above it.
    <div
      ref={rootRef}
      className={cn(
        "relative h-[100dvh] w-screen overflow-hidden",
        hasImports ? "sm:[--chart-h:19rem]" : "sm:[--chart-h:12.75rem]",
      )}
    >
      <div className="absolute inset-0">
        <RouteToolMapLoader
          route={route}
          startKm={range.startKm}
          endKm={range.endKm}
          cameraRequest={cameraRequest}
          unit={unit}
          hoverKm={hoverKm}
          importedSpans={importedSpans}
          ghostSpans={ghostSpans}
          otherFiles={otherFiles}
          edit={edit}
          view={view}
          onViewChange={onViewChange}
          filesPanel={<FilesPanelBody {...filesProps} />}
        />
        <LockupPanel className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] z-10 sm:top-6 sm:left-6" />
        <ToolPalette {...palette} canUndo={canUndo} canRedo={canRedo} />
        <FilesPanel {...filesProps} />

        {/* Desktop: the section stats (or the imported-routes comparison) as a
            card down the right edge. */}
        <div className="panel animate-in fade-in-0 slide-in-from-right-2 absolute top-24 right-6 z-10 max-h-[calc(100%-var(--chart-h)-9rem)] w-80 overflow-y-auto [scrollbar-width:thin] px-5 pt-4 pb-1 max-sm:hidden">
          {hasImports ? comparison : segmentStats}
        </div>

        {/* Phones: the same content in a pull-up sheet over the map, anchored
            inside the map's own box so it always opens from the exact seam with
            the chart below. */}
        <MobileStatsDrawer
          open={level === 2}
          onToggle={() => setLevel((l) => (l === 2 ? 1 : 2))}
          onStep={stepLevel}
          label={hasImports ? "imported routes" : "selected section"}
          peek={
            hasImports ? (
              `${importedRoutes.length} import${importedRoutes.length === 1 ? "" : "s"} · ${formatDistance(importedRoutes.reduce((t, r) => t + importedRouteTotalKm(r), 0), unit)} → ${formatDistance(importedSpans.length ? importedSpans[importedSpans.length - 1].endKm - importedSpans[0].startKm : 0, unit)} on the route`
            ) : (
              `${formatDistance(stats.rawDistanceKm, unit)} · feels like ${formatDistance(stats.effectiveFlatDistanceKm, unit)} flat`
            )
          }
        >
          <div className="px-4 pt-3">{hasImports ? comparison : segmentStats}</div>
        </MobileStatsDrawer>
      </div>

      {/* The elevation card. Phones: a flat strip under the map. sm+: a floating
          card along the bottom. */}
      <div ref={stripRef} className="bg-card text-card-foreground border-t max-sm:absolute max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:max-h-[55%] max-sm:overflow-y-auto max-sm:pb-[env(safe-area-inset-bottom)] sm:panel sm:animate-in sm:fade-in-0 sm:slide-in-from-bottom-2 sm:absolute sm:right-6 sm:bottom-6 sm:left-6 sm:z-10 sm:border-t-0">
        <div
          className={cn(
            "max-sm:grid max-sm:transition-[grid-template-rows] max-sm:duration-300 max-sm:ease-out motion-reduce:transition-none",
            chartHidden ? "max-sm:grid-rows-[0fr]" : "max-sm:grid-rows-[1fr]",
          )}
        >
        <div className="max-sm:min-h-0 max-sm:overflow-hidden" inert={chartHidden}>
        <div className="flex items-center gap-4 px-5 pt-3 max-sm:justify-end max-sm:px-2 max-sm:pt-1">
          <h3 className="eyebrow text-muted-foreground min-w-0 truncate text-xs max-sm:hidden">
            {hasImports ? `${route.name} · Elevation, with imported efforts mapped on` : "Elevation · coloured by slope"}
          </h3>
          <div className="ml-auto flex items-center gap-4">
            {hasImports ? (
              <p className="text-muted-foreground text-xs max-lg:hidden">Drag the lower track to slide where the imports start</p>
            ) : (
              <ul className="text-muted-foreground flex items-center gap-3 text-xs max-lg:hidden" aria-label="Slope colours">
                {SLOPE_LEGEND.map((l) => (
                  <li key={l.label} className="flex items-center gap-1.5">
                    <span className={cn("size-2.5 rounded-[2px]", l.swatch)} aria-hidden />
                    {l.label}
                  </li>
                ))}
              </ul>
            )}
            <RouteChartToolbar
              unit={unit}
              onUnitChange={onUnitChange}
              onZoomIn={() => chartRef.current?.zoomBy(1 / ZOOM_STEP)}
              onZoomOut={() => chartRef.current?.zoomBy(ZOOM_STEP)}
              onFitSelection={() => frame(range)}
              range={range}
              totalKm={totalKm}
              onCrop={() => dispatch({ type: "crop", id: activeId, startKm: range.startKm, endKm: range.endKm })}
              onSplit={(atKm) => dispatch({ type: "split", id: activeId, atKm, ids: [crypto.randomUUID(), crypto.randomUUID()] })}
              onReset={() => {
                setRange({ startKm: 0, endKm: totalKm });
                chartRef.current?.reset();
                setCameraRequest({ kind: "route", id: Date.now() });
              }}
            />
          </div>
        </div>
        <div className="px-5 pt-2 pb-3 max-sm:pr-3 max-sm:pl-1">
          <RouteElevationSelector
            ref={chartRef}
            route={route}
            chartClassName={cn("h-24 sm:h-[5.5rem]", hasImports && "sm:h-[6.25rem]")}
            startKm={range.startKm}
            endKm={range.endKm}
            totalKm={totalKm}
            onRangeChange={setRange}
            unit={unit}
            onHoverKm={setHoverKm}
            onViewChange={setImportedView}
            importedSpans={importedSpans}
            ghostSpans={ghostSpans}
            below={
              hasImports && (
                <div className="relative mt-8 h-16 max-sm:mt-6 max-sm:h-14">
                  <span className="eyebrow text-muted-foreground absolute top-1/2 right-full mr-2 -translate-y-1/2 text-2xs max-sm:hidden">
                    Imports
                  </span>
                  <ImportedRouteLayer
                    view={importedView}
                    routes={importedRoutes}
                    layerOffsetKm={layerOffsetKm}
                    spans={importedSpans}
                    ghosts={cascade.ghosts}
                    onLayerOffsetChange={onLayerOffsetChange}
                    className="size-full"
                  />
                </div>
              )
            }
          />
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}
