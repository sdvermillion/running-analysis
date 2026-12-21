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
import type { Unit } from "@/lib/format";
import type { RouteGradientPoint } from "@/lib/routeProfile";

export interface ImportRouteControlProps {
  imported: ImportedRoute[];
  unit: Unit;
  onAdd: (route: ImportedRoute) => void;
  onRemove: (id: string) => void;
  onReorder: (next: ImportedRoute[]) => void;
}

type PendingGpx = { fileName: string; profile: RouteGradientPoint[]; hasElevation: boolean };

type Phase =
  | { kind: "idle" }
  | { kind: "gpxParsed"; pending: PendingGpx }
  | { kind: "error"; message: string };

export default function ImportRouteControl({ imported, unit, onAdd, onRemove, onReorder }: ImportRouteControlProps) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => setPhase({ kind: "idle" });

  const handleFile = async (file: File) => {
    try {
      const { name, points } = await readGpxFile(file);
      const { profile, hasElevation } = buildGradientProfile(points);
      setPhase({ kind: "gpxParsed", pending: { fileName: name, profile, hasElevation } });
    } catch (err) {
      setPhase({ kind: "error", message: gpxErrorMessage(err) });
    }
  };

  const confirmGpx = (pending: PendingGpx, activityType: "run" | "walk") => {
    onAdd({
      id: crypto.randomUUID(),
      name: pending.fileName,
      source: "gpx",
      activityType,
      profile: pending.profile,
      hasElevation: pending.hasElevation,
    });
    setOpen(false);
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
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <Upload className="size-3.5" />
        Import route
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <h4 className="text-sm font-semibold">Import an activity to compare</h4>

        {phase.kind === "idle" && (
          <div className="mt-3 flex flex-col gap-2">
            {imported.length > 0 && (
              <div className="border-b pb-2">
                <ImportedRouteList routes={imported} unit={unit} onRemove={onRemove} onReorder={onReorder} />
              </div>
            )}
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
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              Upload GPX file
            </Button>
          </div>
        )}

        {phase.kind === "gpxParsed" && (
          <GpxTypePicker
            pending={phase.pending}
            onConfirm={(type) => confirmGpx(phase.pending, type)}
            onCancel={reset}
          />
        )}

        {phase.kind === "error" && (
          <div className="mt-3 flex flex-col gap-2">
            <p className="text-destructive text-xs">{phase.message}</p>
            <Button variant="outline" size="sm" onClick={reset}>
              Try again
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function GpxTypePicker({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: PendingGpx;
  onConfirm: (type: "run" | "walk") => void;
  onCancel: () => void;
}) {
  const [activityType, setActivityType] = useState<"run" | "walk">("run");
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div>
        <p className="text-sm font-medium">{pending.fileName}</p>
        {!pending.hasElevation && (
          <p className="text-muted-foreground text-xs">Elevation data wasn&apos;t available — treated as flat.</p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">Which activity was this?</span>
        <SegmentedControl
          aria-label="Activity type"
          value={activityType}
          onValueChange={setActivityType}
          options={[
            { value: "walk", label: "Walk" },
            { value: "run", label: "Run" },
          ]}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={() => onConfirm(activityType)}>
          Add to timeline
        </Button>
      </div>
    </div>
  );
}
