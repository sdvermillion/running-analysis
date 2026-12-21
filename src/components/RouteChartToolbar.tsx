"use client";

import { RotateCcw, ScanSearch, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { Unit } from "@/lib/format";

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
}: {
  unit: Unit;
  onUnitChange: (next: Unit) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitSelection: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex items-center gap-0.5">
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
