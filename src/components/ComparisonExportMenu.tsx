"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, ImageDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buildComparison, comparisonCsv, comparisonFileName } from "@/lib/comparisonExport";
import { downloadBlob } from "@/lib/download";
import type { Unit } from "@/lib/format";
import type { ImportedRoute, ImportedRouteSpan } from "@/lib/importedRoute";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { cn } from "@/lib/utils";

const ITEM =
  "hover:bg-muted focus-visible:ring-ring/50 flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium outline-none focus-visible:ring-3 disabled:opacity-50 max-sm:min-h-11";

// Saves the comparison to keep or share: an image card, or a CSV for a
// spreadsheet. Both are made in this browser; nothing is uploaded.
export default function ComparisonExportMenu({
  reference,
  routes,
  spans,
  unit,
}: {
  reference: ReferenceRoute;
  routes: ImportedRoute[];
  spans: ImportedRouteSpan[];
  unit: Unit;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (kind: "image" | "csv") => {
    setBusy(true);
    setError(null);
    try {
      const comparison = buildComparison(reference, routes, spans);
      if (kind === "csv") {
        downloadBlob(
          new Blob([comparisonCsv(comparison, unit)], { type: "text/csv;charset=utf-8" }),
          comparisonFileName(comparison, "csv"),
        );
      } else {
        // The image code is only needed now, and only in the browser.
        const { renderComparisonPng } = await import("@/lib/comparisonImage");
        downloadBlob(await renderComparisonPng(comparison, reference, spans, unit), comparisonFileName(comparison, "png"));
      }
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setError(null);
      }}
    >
      <PopoverTrigger
        aria-label="Save or share this comparison"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "ml-auto")}
      >
        <Download />
        Save
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" className="w-60 p-1.5">
        <button type="button" className={ITEM} disabled={busy} onClick={() => save("image")}>
          <ImageDown className="size-4 shrink-0" />
          <span className="flex flex-col">
            <span>Save as image</span>
            <span className="text-muted-foreground text-xs font-normal">A PNG card to share</span>
          </span>
        </button>
        <button type="button" className={ITEM} disabled={busy} onClick={() => save("csv")}>
          <FileSpreadsheet className="size-4 shrink-0" />
          <span className="flex flex-col">
            <span>Download CSV</span>
            <span className="text-muted-foreground text-xs font-normal">For a spreadsheet</span>
          </span>
        </button>
        {error && (
          <p role="alert" className="text-destructive px-2.5 py-1.5 text-xs">
            {error}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
