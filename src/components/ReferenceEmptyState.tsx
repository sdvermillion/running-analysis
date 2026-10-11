"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useReferenceGpxPicker } from "@/components/ReferenceRouteControl";
import type { ReadGpxResult } from "@/lib/gpx/readGpxFile";
import { cn } from "@/lib/utils";

// First screen: nothing to show until a reference route is chosen. Accepts a
// GPX by button or by dropping it anywhere on the page.
export default function ReferenceEmptyState({ onPick }: { onPick: (gpx: ReadGpxResult) => void }) {
  const picker = useReferenceGpxPicker(onPick);
  const [dragging, setDragging] = useState(false);

  return (
    <main
      className="flex h-[100dvh] w-screen items-center justify-center p-6"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) picker.load(file);
      }}
    >
      <div
        className={cn(
          "bg-card flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
          dragging && "border-primary bg-accent",
        )}
      >
        <h1 className="text-xl font-semibold">Route Tool</h1>
        <p className="text-muted-foreground text-sm">
          Start with a reference route. Pick sections of it to see distance, elevation and flat-equivalent effort, then
          import other activities to see how they would map onto it.
        </p>
        {picker.input}
        <Button onClick={picker.open}>
          <Upload className="size-4" />
          Choose a GPX file
        </Button>
        <p className="text-muted-foreground text-xs">or drop one here. Files stay in your browser.</p>
        {picker.error && <p className="text-destructive text-sm">{picker.error}</p>}
      </div>
    </main>
  );
}
