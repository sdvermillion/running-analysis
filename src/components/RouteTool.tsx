"use client";

import { useMemo, useRef, useState } from "react";
import RouteToolMapLoader from "@/components/RouteToolMapLoader";
import RouteElevationSelector, { type RouteChartHandle } from "@/components/RouteElevationSelector";
import RouteSegmentStatsPanel from "@/components/RouteSegmentStatsPanel";
import ImportedRouteComparisonPanel from "@/components/ImportedRouteComparisonPanel";
import MobileStatsDrawer from "@/components/MobileStatsDrawer";
import RouteChartToolbar, { type Range } from "@/components/RouteChartToolbar";
import ImportRouteControl from "@/components/ImportRouteControl";
import ImportedRouteLayer from "@/components/ImportedRouteLayer";
import ReferenceRouteControl from "@/components/ReferenceRouteControl";
import ReferenceEmptyState from "@/components/ReferenceEmptyState";
import type { CameraRequest } from "@/components/RouteToolMap";
import { computeSegmentStats } from "@/lib/routeSegmentStats";
import { importedSequenceSpans, type ImportedRoute } from "@/lib/importedRoute";
import { buildReferenceRoute, type ReferenceRoute } from "@/lib/referenceRoute";
import type { ReadGpxResult } from "@/lib/gpx/readGpxFile";
import { formatDistance, type Unit } from "@/lib/format";

// Zoom step for the toolbar's +/− buttons.
const ZOOM_STEP = 1.6;

// Everything here is client-side and session-only: the reference route and any
// imports live in memory, nothing is uploaded or persisted. The reference route
// is chosen at runtime (a GPX), so there's an empty state until one is loaded.
export default function RouteTool() {
  const [route, setRoute] = useState<ReferenceRoute | null>(null);
  const [unit, setUnit] = useState<Unit>("km");
  // Imports are independent of the reference's geometry (each carries its own
  // profile), so they survive swapping the reference route.
  const [importedRoutes, setImportedRoutes] = useState<ImportedRoute[]>([]);

  const pickReference = ({ name, points }: ReadGpxResult) => setRoute(buildReferenceRoute(name, points));

  if (!route) return <ReferenceEmptyState onPick={pickReference} />;

  return (
    <RouteWorkspace
      // Fresh selection, chart view, camera and layer position per reference.
      key={route.id}
      route={route}
      unit={unit}
      onUnitChange={setUnit}
      importedRoutes={importedRoutes}
      onImportedRoutesChange={setImportedRoutes}
      onPickReference={pickReference}
    />
  );
}

function RouteWorkspace({
  route,
  unit,
  onUnitChange,
  importedRoutes,
  onImportedRoutesChange,
  onPickReference,
}: {
  route: ReferenceRoute;
  unit: Unit;
  onUnitChange: (next: Unit) => void;
  importedRoutes: ImportedRoute[];
  onImportedRoutesChange: React.Dispatch<React.SetStateAction<ImportedRoute[]>>;
  onPickReference: (gpx: ReadGpxResult) => void;
}) {
  const totalKm = route.totalKm;
  const [range, setRange] = useState<Range>({ startKm: 0, endKm: totalKm });
  const [activityType, setActivityType] = useState<"run" | "walk">("run");
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const chartRef = useRef<RouteChartHandle>(null);
  // Imports sit end-to-end as clips on one "layer" track (placeImportedRoutes),
  // starting at layerOffsetKm on the reference route's km axis; reordering is
  // just reordering the importedRoutes array.
  const [layerOffsetKm, setLayerOffsetKm] = useState(0);
  const [importedView, setImportedView] = useState<Range>({ startKm: 0, endKm: totalKm });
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
        />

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
                <ReferenceRouteControl route={route} unit={unit} onPick={onPickReference} />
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
