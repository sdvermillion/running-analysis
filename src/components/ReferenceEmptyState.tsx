"use client";

import { useState } from "react";
import { Loader2, Mountain, Plus, Upload } from "lucide-react";
import BrandFooter, { AdventurizerLogo } from "@/components/BrandFooter";
import ThemeSwitch from "@/components/ThemeSwitch";
import { Button } from "@/components/ui/button";
import { useGpxFilesPicker } from "@/components/useGpxFilesPicker";
import type { GpxFile } from "@/lib/doc/types";
import { FILE_COLORS } from "@/lib/doc/workspace";
import { gpxErrorMessage, readGpxDocumentUrl } from "@/lib/gpx/readGpxFile";
import { PRESET_ROUTES, type PresetRoute } from "@/lib/presetRoutes";
import { cn } from "@/lib/utils";

// First screen: nothing to show until a GPX is opened. Accepts files by button
// or by dropping them anywhere on the page.
export default function ReferenceEmptyState({
  onFiles,
  onNewRoute,
}: {
  onFiles: (files: GpxFile[]) => void;
  onNewRoute: () => void;
}) {
  const picker = useGpxFilesPicker(onFiles, () => 0);
  const [dragging, setDragging] = useState(false);
  const [loadingPreset, setLoadingPreset] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);

  const openPreset = async (preset: PresetRoute) => {
    setLoadingPreset(preset.id);
    setPresetError(null);
    try {
      const doc = await readGpxDocumentUrl(preset.url, preset.name);
      onFiles([{ id: crypto.randomUUID(), color: FILE_COLORS[0], visible: true, ...doc }]);
    } catch (err) {
      setPresetError(gpxErrorMessage(err));
      setLoadingPreset(null);
    }
  };

  return (
    <main
      className="relative flex h-[100dvh] w-screen flex-col items-center justify-center gap-8 overflow-y-auto p-6"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) picker.load(e.dataTransfer.files);
      }}
    >
      <ThemeSwitch className="absolute top-3 right-3 z-10" />
      <div
        className={cn(
          "panel animate-in fade-in-0 slide-in-from-bottom-2 relative flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border-2 border-dashed p-10 text-center shadow-lg transition-colors duration-300",
          dragging && "border-primary bg-accent",
        )}
      >
        <AdventurizerLogo className="h-10" />
        <p className="eyebrow text-muted-foreground text-xs">Plan · edit · compare effort</p>
        <h1 className="font-display text-3xl font-bold tracking-wide uppercase">
          Route<span className="text-primary">Lab</span>
        </h1>
        <p className="text-muted-foreground text-sm">
          Draw a new route on the map, or open one or more GPX files. Pick sections of a route to see distance, elevation and flat-equivalent effort,
          then import other activities to see how they would map onto it.
        </p>
        {picker.input}
        <Button onClick={picker.open}>
          <Upload className="size-4" />
          Open GPX files
        </Button>
        <Button variant="outline" onClick={onNewRoute}>
          <Plus className="size-4" />
          New route
        </Button>
        <p className="text-muted-foreground text-xs">or drop them here. Files stay in your browser.</p>
        {picker.error && <p className="text-destructive text-sm">{picker.error}</p>}
        <div className="border-border mt-2 flex w-full flex-col gap-2 border-t pt-4">
          <p className="eyebrow text-muted-foreground text-xs">Or try a reference route</p>
          {PRESET_ROUTES.map((preset) => (
            <Button
              key={preset.id}
              variant="outline"
              className="h-auto justify-start gap-3 py-2 text-left"
              disabled={loadingPreset !== null}
              onClick={() => openPreset(preset)}
            >
              {loadingPreset === preset.id ? <Loader2 className="size-4 animate-spin" /> : <Mountain className="size-4" />}
              <span className="flex flex-col">
                <span>{preset.name}</span>
                <span className="text-muted-foreground text-xs font-normal">{preset.detail}</span>
              </span>
            </Button>
          ))}
          {presetError && <p className="text-destructive text-sm">{presetError}</p>}
        </div>
      </div>
      <div className="relative">
        <BrandFooter />
      </div>
    </main>
  );
}
