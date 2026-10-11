"use client";

import { useState } from "react";
import { ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

// A bottom sheet for the stats/comparison panel on phones, rendered inside
// the map's own (relative) box and opening *upward over the map* rather
// than over the chart strip below — so the elevation chart and the
// imported-route layer (which you drag to see comparison numbers change)
// stay fully visible and interactive while the sheet is open.
//
// It fills that box (`inset-0`) and is bottom-pinned within it with only its
// height animating, so it always opens from the exact seam with the strip
// below regardless of that strip's own (content-driven) height, rather than
// a hardcoded offset that could drift out of sync with it.
const COLLAPSED_HEIGHT_CLASS = "max-h-11";
// A cap relative to the map's own height, not a fixed height — animating
// max-height (rather than height) lets a short panel stop growing once its
// content does, instead of stretching to fill the cap and leaving dead
// space above the handle.
const OPEN_HEIGHT_CLASS = "max-h-[70%]";

export default function MobileStatsDrawer({
  peek,
  label,
  children,
}: {
  // One-line summary shown on the collapsed handle, e.g. "12.4 km · feels like 14.1 km flat".
  peek: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 sm:hidden">
      {open && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => setOpen(false)}
          className="pointer-events-auto absolute inset-0 bg-black/10"
        />
      )}
      <div
        className={cn(
          "bg-card text-card-foreground pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl border-t shadow-2xl transition-[max-height] duration-300 ease-out motion-reduce:transition-none",
          open ? OPEN_HEIGHT_CLASS : COLLAPSED_HEIGHT_CLASS,
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? `Hide ${label}` : `Show ${label}`}
          className="flex shrink-0 flex-col items-center gap-1.5 px-4 pt-2 pb-2.5"
        >
          <span className="bg-border h-1 w-9 shrink-0 rounded-full" aria-hidden />
          <span className="flex w-full items-center justify-between gap-2">
            <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">{peek}</span>
            <ChevronUp
              className={cn("text-muted-foreground size-4 shrink-0 transition-transform", open && "rotate-180")}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
