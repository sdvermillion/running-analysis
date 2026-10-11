"use client";

import { useRef, useState } from "react";
import { MapPinned } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { gpxErrorMessage, readGpxFile, type ReadGpxResult } from "@/lib/gpx/readGpxFile";
import { formatDistance, type Unit } from "@/lib/format";
import type { ReferenceRoute } from "@/lib/referenceRoute";

// Opens a native file picker for a GPX and hands the parsed result up — shared
// by the empty state's big button and the toolbar's "replace" control.
export function useReferenceGpxPicker(onPick: (gpx: ReadGpxResult) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (file: File) => {
    try {
      onPick(await readGpxFile(file));
      setError(null);
    } catch (err) {
      setError(gpxErrorMessage(err));
    }
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept=".gpx"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) load(file);
        e.target.value = "";
      }}
    />
  );

  return { input, error, open: () => inputRef.current?.click(), load, clearError: () => setError(null) };
}

export default function ReferenceRouteControl({
  route,
  unit,
  onPick,
}: {
  route: ReferenceRoute;
  unit: Unit;
  onPick: (gpx: ReadGpxResult) => void;
}) {
  const [open, setOpen] = useState(false);
  const picker = useReferenceGpxPicker((gpx) => {
    onPick(gpx);
    setOpen(false);
  });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) picker.clearError();
      }}
    >
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <MapPinned className="size-3.5" />
        Reference route
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <h4 className="text-sm font-semibold">Reference route</h4>
        <p className="mt-2 text-sm font-medium">{route.name}</p>
        <p className="text-muted-foreground text-xs">
          {formatDistance(route.totalKm, unit)}
          {!route.hasElevation && " · no elevation data, treated as flat"}
        </p>
        <p className="text-muted-foreground mt-2 text-xs">
          The route you pick sections from. Imported routes are compared against its terrain.
        </p>
        {picker.input}
        <Button variant="outline" size="sm" className="mt-3 w-full" onClick={picker.open}>
          Replace with another GPX
        </Button>
        {picker.error && <p className="text-destructive mt-2 text-xs">{picker.error}</p>}
      </PopoverContent>
    </Popover>
  );
}
