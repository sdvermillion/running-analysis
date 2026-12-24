"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ListMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { countPoints, minimumPoints, reduceFile, reduceToCount, summarizeReduction } from "@/lib/doc/reduce";
import type { GpxFile } from "@/lib/doc/types";
import type { WorkspaceAction } from "@/lib/doc/workspace";
import { formatDistance, formatElevation, type Unit } from "@/lib/format";
import { buildReferenceRoute } from "@/lib/referenceRoute";
import { computeSegmentStats } from "@/lib/routeSegmentStats";
import type { GpxPoint } from "@/lib/gpx/parseGpx";
import { cn } from "@/lib/utils";

type Mode = "tolerance" | "target";

// More than this change in the climbing total is worth a warning.
const GAIN_WARN_PERCENT = 3;

function gainOf(name: string, segments: GpxPoint[][]): number | null {
  const route = buildReferenceRoute(name, segments.flat());
  return route.hasElevation ? computeSegmentStats(route, 0, route.totalKm, "run").totalGainM : null;
}

const pct = (before: number, after: number) => (before === 0 ? 0 : ((after - before) / before) * 100);

function Row({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("font-display font-semibold tabular-nums", warn && "text-destructive")}>{value}</dd>
    </div>
  );
}

function ReduceBody({
  file,
  unit,
  dispatch,
  onDone,
}: {
  file: GpxFile;
  unit: Unit;
  dispatch: React.Dispatch<WorkspaceAction>;
  onDone: () => void;
}) {
  const total = countPoints(file.segments);
  const minimum = minimumPoints(file);
  const [mode, setMode] = useState<Mode>("tolerance");
  const [tolerance, setTolerance] = useState(5);
  const [target, setTarget] = useState(() => Math.max(minimum, Math.round(total / 2)));
  // Heavy files take a moment to simplify: let the control stay responsive.
  const tol = useDeferredValue(tolerance);
  const goal = useDeferredValue(target);

  const result = useMemo(
    () => (mode === "tolerance" ? reduceFile(file, tol) : reduceToCount(file, goal).reduced),
    [file, mode, tol, goal],
  );
  const summary = useMemo(() => summarizeReduction(file.segments, result.segments), [file.segments, result.segments]);
  const gainBefore = useMemo(() => gainOf(file.name, file.segments), [file.name, file.segments]);
  const gainAfter = useMemo(() => gainOf(file.name, result.segments), [file.name, result.segments]);

  const removed = summary.pointsBefore - summary.pointsAfter;
  const gainChange = gainBefore !== null && gainAfter !== null ? pct(gainBefore, gainAfter) : null;
  const gainWarn = gainChange !== null && Math.abs(gainChange) > GAIN_WARN_PERCENT;
  const belowMinimum = mode === "target" && goal < minimum;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h4 className="eyebrow text-sm">Reduce points</h4>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Removes points that barely change the shape, so the file is lighter on a watch. Points you placed are kept.
        </p>
      </div>

      <SegmentedControl
        aria-label="How to choose how many points to keep"
        value={mode}
        onValueChange={setMode}
        fill
        options={[
          { value: "tolerance", label: "By tolerance" },
          { value: "target", label: "By point count" },
        ]}
      />

      {mode === "tolerance" ? (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="flex items-baseline justify-between">
            <span className="font-medium">Tolerance</span>
            <span className="font-display font-semibold tabular-nums">{tolerance} m</span>
          </span>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={tolerance}
            onChange={(e) => setTolerance(Number(e.target.value))}
            className="accent-primary h-6 w-full max-sm:h-11"
          />
          <span className="text-muted-foreground text-xs">
            A point goes only if the line stays within this distance of it, sideways and in height.
          </span>
        </label>
      ) : (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Keep at most</span>
          <Input
            type="number"
            inputMode="numeric"
            min={minimum}
            max={total}
            value={target}
            onChange={(e) => setTarget(Math.max(2, Math.min(total, Math.round(Number(e.target.value) || 2))))}
            className="text-base sm:text-sm"
            aria-label="Number of points to keep"
          />
          <span className="text-muted-foreground text-xs">
            {belowMinimum
              ? `${minimum.toLocaleString()} is the fewest this file can have, with its ends and the points you placed.`
              : "Uses the gentlest tolerance that gets there."}
          </span>
        </label>
      )}

      <dl className="border-border border-t pt-2" aria-live="polite" aria-label="What this does">
        <Row
          label="Points"
          value={`${summary.pointsBefore.toLocaleString()} → ${summary.pointsAfter.toLocaleString()}`}
        />
        <Row label="Removed" value={`${removed.toLocaleString()} (${Math.round((removed / Math.max(1, summary.pointsBefore)) * 100)}%)`} />
        <Row label="Line moves by up to" value={`${summary.maxDeviationM.toFixed(summary.maxDeviationM < 10 ? 1 : 0)} m`} />
        <Row
          label="Length"
          value={`${formatDistance(summary.lengthBeforeKm, unit, 2)} → ${formatDistance(summary.lengthAfterKm, unit, 2)}`}
        />
        {gainBefore !== null && gainAfter !== null && (
          <Row
            label="Elevation gain"
            value={`${formatElevation(gainBefore, unit)} → ${formatElevation(gainAfter, unit)}`}
            warn={gainWarn}
          />
        )}
      </dl>
      {gainWarn && gainChange !== null && (
        <p role="status" className="text-destructive -mt-1.5 text-xs">
          The climbing total changes by {Math.abs(gainChange).toFixed(1)}%. A smaller tolerance keeps more of the terrain.
        </p>
      )}

      <div className="flex gap-1.5">
        <Button
          className="flex-1"
          disabled={removed <= 0}
          onClick={() => {
            dispatch({ type: "setSegments", id: file.id, segments: result.segments, anchors: result.anchors });
            onDone();
          }}
        >
          {removed <= 0 ? "Nothing to remove" : `Remove ${removed.toLocaleString()} points`}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

// "Reduce points" for the active file, as a button with a popover. The work
// only happens while the popover is open.
export default function ReducePointsControl({
  file,
  unit,
  dispatch,
}: {
  file: GpxFile;
  unit: Unit;
  dispatch: React.Dispatch<WorkspaceAction>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Reduce points"
        title="Reduce points"
        className="hover:bg-muted aria-expanded:bg-muted focus-visible:ring-ring/50 inline-flex size-6 items-center justify-center rounded-[min(var(--radius-md),10px)] outline-none focus-visible:ring-3 max-sm:size-11 [&_svg]:size-3"
      >
        <ListMinus />
      </PopoverTrigger>
      <PopoverContent side="right" align="start" className="w-80">
        {/* A new file starts a fresh panel (its own point count and defaults). */}
        <ReduceBody key={file.id} file={file} unit={unit} dispatch={dispatch} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
