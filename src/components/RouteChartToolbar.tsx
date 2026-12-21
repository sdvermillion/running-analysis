"use client";

import { useState } from "react";
import { RotateCcw, ScanSearch, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { fromUnit, toUnit, type Unit } from "@/lib/format";

export interface Range {
  startKm: number;
  endKm: number;
}

// A distance field (shown in the chosen unit, committed back as km) that
// edits a draft and only commits on blur/Enter, so typing "1" on the way to
// "120" doesn't yank the selection around.
function DistanceInput({
  label,
  valueKm,
  unit,
  onCommit,
}: {
  label: string;
  valueKm: number;
  unit: Unit;
  onCommit: (km: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const value = Number.parseFloat(draft);
    if (Number.isFinite(value)) onCommit(fromUnit(value, unit));
    setDraft(null);
  };

  return (
    <Input
      aria-label={label}
      type="number"
      inputMode="decimal"
      step="0.1"
      value={draft ?? toUnit(valueKm, unit).toFixed(1)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      // text-base below sm: 16px keeps iOS from zooming the page on focus.
      className="h-8 w-20 text-base tabular-nums sm:text-sm"
    />
  );
}

// Controls above the elevation chart: exact start/end and zoom buttons (the
// chart's wheel/pinch zoom works too, but isn't discoverable on its own —
// hence the hint).
export default function RouteChartToolbar({
  range,
  totalKm,
  unit,
  onUnitChange,
  onRangeChange,
  onZoomIn,
  onZoomOut,
  onFitSelection,
  onReset,
  importControl,
}: {
  range: Range;
  totalKm: number;
  unit: Unit;
  onUnitChange: (next: Unit) => void;
  onRangeChange: (next: Range) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitSelection: () => void;
  onReset: () => void;
  // Slot for the "import an activity to compare" control — kept out of this
  // otherwise import-agnostic toolbar; the caller decides what fills it.
  importControl?: React.ReactNode;
}) {
  const clamp = (km: number) => Math.max(0, Math.min(totalKm, km));

  return (
    // Two fixed rows on phones (range, then zoom) instead of letting the
    // groups flex-wrap wherever they happen to break. sm+ has room for both
    // in one row.
    <div className="flex flex-col gap-2 border-b px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2">
      <div className="flex items-center gap-1.5 text-sm">
        <DistanceInput
          label={`Section start (${unit})`}
          valueKm={range.startKm}
          unit={unit}
          onCommit={(km) => onRangeChange({ startKm: Math.min(clamp(km), range.endKm), endKm: range.endKm })}
        />
        <span className="text-muted-foreground">to</span>
        <DistanceInput
          label={`Section end (${unit})`}
          valueKm={range.endKm}
          unit={unit}
          onCommit={(km) => onRangeChange({ startKm: range.startKm, endKm: Math.max(clamp(km), range.startKm) })}
        />
        <SegmentedControl
          aria-label="Distance unit"
          value={unit}
          onValueChange={onUnitChange}
          options={[
            { value: "km", label: "km" },
            { value: "mi", label: "mi" },
          ]}
        />
      </div>

      <div className="flex items-center gap-1 sm:ml-auto">
        <span className="text-muted-foreground mr-2 hidden text-xs lg:inline">
          Drag the handles to select · ⌘/Ctrl + scroll to zoom
        </span>
        <span className="text-muted-foreground mr-1 text-xs sm:hidden">Pinch to zoom</span>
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
        {importControl}
      </div>
    </div>
  );
}
