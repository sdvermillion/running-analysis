"use client";

import { useRef } from "react";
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
const COLLAPSED_HEIGHT_CLASS = "max-h-[4.75rem]";
// A cap relative to the map's own height, not a fixed height — animating
// max-height (rather than height) lets a short panel stop growing once its
// content does, instead of stretching to fill the cap and leaving dead
// space above the handle.
const OPEN_HEIGHT_CLASS = "max-h-[70%]";

export default function MobileStatsDrawer({
  open,
  onToggle,
  onStep,
  peek,
  label,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  // One swipe step up (+1) or down (-1) through the whole bottom stack.
  onStep: (d: 1 | -1) => void;
  // One-line summary shown on the collapsed handle, e.g. "12.4 km · feels like 14.1 km flat".
  peek: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  // The one control for the whole bottom stack: a vertical swipe on the
  // handle, summary bar or sheet steps it open/closed (see RouteTool).
  const swipe = useRef<{ y: number; canStep: boolean } | null>(null);
  const SWIPE_PX = 36;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 bottom-[var(--strip-h,0px)] z-20 sm:hidden">
      {open && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={onToggle}
          className="pointer-events-auto absolute inset-0"
        />
      )}
      <div
        className={cn(
          "bg-card text-card-foreground pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl border-t shadow-[0_-8px_24px_rgb(var(--shadow-color)/0.12)] transition-[max-height] duration-300 ease-out motion-reduce:transition-none",
          open ? OPEN_HEIGHT_CLASS : COLLAPSED_HEIGHT_CLASS,
        )}
        onTouchStart={(e) => {
          const scroller = e.currentTarget.querySelector<HTMLElement>("[data-drawer-scroll]");
          // A swipe that starts on the handle or summary bar always moves the
          // stack; one that starts in the stats content only does so when that
          // content is scrolled to the top (otherwise it's just scrolling).
          const inContent = !!scroller && scroller.contains(e.target as Node);
          swipe.current = { y: e.touches[0].clientY, canStep: !inContent || !open || scroller!.scrollTop <= 0 };
        }}
        onTouchEnd={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const dy = e.changedTouches[0].clientY - start.y;
          if (!start.canStep) return;
          if (dy > SWIPE_PX) onStep(-1);
          else if (dy < -SWIPE_PX) onStep(1);
        }}
        onTouchCancel={() => (swipe.current = null)}
      >
        <div className="touch-none shrink-0 py-1">
          <span className="bg-border mx-auto mt-1 block h-1 w-9 rounded-full" aria-hidden />
        </div>
        <div
          data-drawer-scroll
          inert={!open}
          className={cn("min-h-0 flex-1", open ? "overflow-y-auto overscroll-contain" : "overflow-hidden")}
        >
          {children}
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={open ? `Hide ${label}` : `Show ${label}`}
          className="border-border flex min-h-11 shrink-0 items-center justify-between gap-2 border-t px-4 py-2"
        >
          <span className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold">{peek}</span>
          <ChevronUp
            className={cn("text-muted-foreground size-4 shrink-0 transition-transform", !open && "rotate-180")}
          />
        </button>
      </div>
    </div>
  );
}
