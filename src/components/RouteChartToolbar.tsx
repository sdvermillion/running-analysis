"use client";

import { Crop, RotateCcw, ScanSearch, Scissors, ZoomIn, ZoomOut } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatDistance, type Unit } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface Range {
  startKm: number;
  endKm: number;
}

// Zoom and unit controls in the elevation card's header. (The exact start and
// end fields live in the section stats card; wheel/pinch zoom works on the
// chart too but isn't discoverable on its own, hence the buttons.)
export default function ChartControls({
  unit,
  onUnitChange,
  onZoomIn,
  onZoomOut,
  onFitSelection,
  onReset,
  range,
  totalKm,
  onCrop,
  onSplit,
}: {
  unit: Unit;
  onUnitChange: (next: Unit) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitSelection: () => void;
  onReset: () => void;
  // The selection on the chart and the length of the route, to offer the cut
  // actions that make sense for it.
  range: Range;
  totalKm: number;
  // Trim the route to the selection / cut it in two at this distance.
  onCrop: () => void;
  onSplit: (atKm: number) => void;
}) {
  // A selection of the whole route has nothing to crop, and its ends are not places to split.
  const EDGE = 1e-3;
  const startCuts = range.startKm > EDGE;
  const endCuts = range.endKm < totalKm - EDGE;
  const partial = startCuts || endCuts;
  return (
    <div className="flex flex-wrap items-center justify-end gap-0.5">
      {partial && (
        <>
          <Button variant="ghost" size="icon-sm" onClick={onCrop} aria-label="Crop the route to the selection" title="Crop to selection">
            <Crop className="size-4" />
          </Button>
          <Popover>
            <PopoverTrigger
              aria-label="Split the route at the selection"
              title="Split at the selection"
              className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
            >
              <Scissors className="size-4" />
            </PopoverTrigger>
            <PopoverContent side="top" align="end" className="w-60 p-1.5">
              <p className="text-muted-foreground px-2.5 py-1 text-xs">Cut the route in two at an end of the selection.</p>
              {[
                { label: "Split at the start", km: range.startKm, ok: startCuts },
                { label: "Split at the end", km: range.endKm, ok: endCuts },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  disabled={!o.ok}
                  onClick={() => onSplit(o.km)}
                  className="hover:bg-muted focus-visible:ring-ring/50 flex min-h-9 w-full items-baseline justify-between gap-3 rounded-md px-2.5 text-left text-sm font-medium outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-40 max-sm:min-h-11"
                >
                  {o.label}
                  <span className="font-display text-muted-foreground tabular-nums">{formatDistance(o.km, unit)}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <span className="bg-border mx-1 h-5 w-px" aria-hidden />
        </>
      )}
      <Button variant="ghost" size="icon-sm" onClick={onZoomOut} aria-label="Zoom chart out" title="Zoom out">
        <ZoomOut className="size-4" />
      </Button>
      <Button variant="ghost" size="icon-sm" onClick={onZoomIn} aria-label="Zoom chart in" title="Zoom in">
        <ZoomIn className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onFitSelection}
        aria-label="Zoom chart and map to the selection"
        title="Zoom to selection"
      >
        <ScanSearch className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onReset}
        aria-label="Select the whole route and zoom out"
        title="Whole route"
      >
        <RotateCcw className="size-4" />
      </Button>
      <SegmentedControl
        aria-label="Distance unit"
        className="ml-1"
        value={unit}
        onValueChange={onUnitChange}
        options={[
          { value: "km", label: "km" },
          { value: "mi", label: "mi" },
        ]}
      />
    </div>
  );
}
