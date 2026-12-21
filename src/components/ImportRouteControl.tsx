"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImportedRouteList from "@/components/ImportedRouteList";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { buildGradientProfile } from "@/lib/gpx/buildProfile";
import { gpxErrorMessage, readGpxFile } from "@/lib/gpx/readGpxFile";
import type { ImportedRoute } from "@/lib/importedRoute";
import { formatDistance, formatElevation, type Unit } from "@/lib/format";
import type { RouteGradientPoint } from "@/lib/routeProfile";
import { cn } from "@/lib/utils";

export interface ImportRouteControlProps {
  imported: ImportedRoute[];
  unit: Unit;
  // The reference route's name, for the explanation.
  referenceName?: string;
  onAdd: (route: ImportedRoute) => void;
  onRemove: (id: string) => void;
  onReorder: (next: ImportedRoute[]) => void;
}

type Pending = { fileName: string; profile: RouteGradientPoint[]; hasElevation: boolean };

function summarize(pending: Pending, unit: Unit): string {
  const km = pending.profile.length ? pending.profile[pending.profile.length - 1].km : 0;
  let gain = 0;
  for (let i = 1; i < pending.profile.length; i++) {
    const d = pending.profile[i].elevationM - pending.profile[i - 1].elevationM;
    if (d > 0) gain += d;
  }
  return pending.hasElevation
    ? `${formatDistance(km, unit)} · ${formatElevation(gain, unit, { signed: true })} · elevation found`
    : `${formatDistance(km, unit)} · no elevation data, treated as flat`;
}

export default function ImportRouteControl({ imported, unit, referenceName, onAdd, onRemove, onReorder }: ImportRouteControlProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activityType, setActivityType] = useState<"run" | "walk">("run");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setPending(null);
    setError(null);
  };

  const handleFile = async (file: File) => {
    try {
      const { name, points } = await readGpxFile(file);
      const { profile, hasElevation } = buildGradientProfile(points);
      setPending({ fileName: name, profile, hasElevation });
      setError(null);
    } catch (err) {
      setPending(null);
      setError(gpxErrorMessage(err));
    }
  };

  const add = () => {
    if (!pending) return;
    onAdd({
      id: crypto.randomUUID(),
      name: pending.fileName,
      source: "gpx",
      activityType,
      profile: pending.profile,
      hasElevation: pending.hasElevation,
    });
    reset();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <PopoverTrigger render={<Button size="lg" className="h-11 w-full text-[15px] font-semibold" />}>
        <Upload />
        Import route
      </PopoverTrigger>
      <PopoverContent side="right" align="start" sideOffset={16} className="w-[26rem] p-5">
        <h4 className="eyebrow text-sm">Import route</h4>
        <p className="text-muted-foreground mt-1 text-sm">
          Add an activity to see how far its effort would carry you along {referenceName ?? "the reference route"}. Files
          stay in your browser.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".gpx"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className={cn(
            "border-input hover:bg-muted mt-3 flex min-h-16 w-full items-center gap-3.5 rounded-lg border-2 border-dashed px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            dragging && "border-primary bg-muted",
          )}
        >
          <Upload className="size-5 shrink-0" />
          {pending ? (
            <span className="min-w-0">
              <span className="block truncate font-semibold">{pending.fileName}</span>
              <span className="font-display text-muted-foreground block text-sm tabular-nums">{summarize(pending, unit)}</span>
            </span>
          ) : (
            <span className="text-muted-foreground text-sm">Choose a GPX file, or drop one here</span>
          )}
        </button>
        {error && <p className="text-destructive mt-2 text-sm">{error}</p>}

        <h5 className="eyebrow text-muted-foreground mt-4 mb-1.5 text-xs">Activity type</h5>
        <SegmentedControl
          aria-label="Activity type"
          fill
          size="default"
          value={activityType}
          onValueChange={setActivityType}
          options={[
            { value: "run", label: "Run" },
            { value: "walk", label: "Walk" },
          ]}
        />
        <p className="text-muted-foreground mt-2 text-sm">
          Running and walking use different cost curves, so each import is priced with its own type.
        </p>
        <Button size="lg" className="mt-3 h-11 w-full text-[15px] font-semibold" disabled={!pending} onClick={add}>
          Add to track
        </Button>

        {imported.length > 0 && (
          <>
            <h5 className="eyebrow text-muted-foreground mt-5 mb-1 text-xs">In track order</h5>
            <ImportedRouteList routes={imported} unit={unit} onRemove={onRemove} onReorder={onReorder} />
            <p className="text-muted-foreground mt-3 text-sm">
              Drag a handle, or use the arrow keys, to reorder. Order sets where each import lands.
            </p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
