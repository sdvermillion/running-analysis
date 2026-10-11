"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HANDLE_MARGIN_PX } from "@/components/RouteElevationSelector";
import { placeImportedRoutes, type ImportedRoute, type PlacedImportedRoute } from "@/lib/importedRoute";
import { CLIP_PALETTE } from "@/lib/clipPalette";
import { cn } from "@/lib/utils";

interface ViewRange {
  startKm: number;
  endKm: number;
}

export interface ImportedRouteLayerProps {
  view: ViewRange;
  routes: ImportedRoute[];
  layerOffsetKm: number;
  onLayerOffsetChange: (next: number) => void;
  className?: string;
}

// Reference point captured when a drag starts, so the whole sequence tracks
// by delta from where the user grabbed it — mirrors RouteElevationSelector's
// "move" handle. Grabbing anywhere on the track shifts the whole sequence;
// there's nothing else to grab, since the track carries no other controls.
interface PanState {
  anchorClientX: number;
  anchorOffsetKm: number;
}

// A second, always-visible "layer" track on the timeline, styled like the
// reference chart above it: the same area+line terrain rendering, recolored
// per import. Imported routes lay end-to-end like clips in an editor. Dragging anywhere on the track shifts the whole
// sequence's starting point on the reference axis.
export default function ImportedRouteLayer({
  view,
  routes,
  layerOffsetKm,
  onLayerOffsetChange,
  className,
}: ImportedRouteLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<PanState | null>(null);
  const [containerWidthPx, setContainerWidthPx] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setContainerWidthPx(width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const marginFraction = containerWidthPx > 0 ? Math.min(0.49, HANDLE_MARGIN_PX / containerWidthPx) : 0;
  const viewSpan = view.endKm - view.startKm;

  const kmToPct = (km: number): number =>
    viewSpan === 0
      ? marginFraction * 100
      : (marginFraction + ((km - view.startKm) / viewSpan) * (1 - 2 * marginFraction)) * 100;

  const placed = useMemo(() => placeImportedRoutes(routes, layerOffsetKm), [routes, layerOffsetKm]);

  const { minEle, maxEle } = useMemo(() => {
    const visible = placed.filter((p) => p.endKm >= view.startKm && p.startKm <= view.endKm);
    const pool = visible.length > 0 ? visible : placed;
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of pool) {
      for (const pt of p.route.profile) {
        if (pt.elevationM < lo) lo = pt.elevationM;
        if (pt.elevationM > hi) hi = pt.elevationM;
      }
    }
    if (!Number.isFinite(lo)) return { minEle: 0, maxEle: 1 };
    return { minEle: lo, maxEle: hi };
  }, [placed, view.startKm, view.endKm]);
  const eleSpan = maxEle - minEle || 1;

  const clipPath = (p: PlacedImportedRoute): string => {
    const toXY = (km: number, elevationM: number): [number, number] => [
      kmToPct(km),
      100 - ((elevationM - minEle) / eleSpan) * 100,
    ];
    const line = p.route.profile
      .map((pt, i) => `${i === 0 ? "M" : "L"}${toXY(p.startKm + pt.km, pt.elevationM).join(",")}`)
      .join(" ");
    const [firstX] = toXY(p.startKm, p.route.profile[0].elevationM);
    const [lastX] = toXY(p.endKm, p.route.profile[p.route.profile.length - 1].elevationM);
    return `${line} L${lastX},100 L${firstX},100 Z`;
  };

  // When the reference chart is zoomed or panned away from the clips, a
  // drag's km-per-pixel is the (tiny) view scale, so they'd be effectively
  // unreachable — see beginPan.
  const anyClipInView = placed.some((p) => p.endKm >= view.startKm && p.startKm <= view.endKm);

  const beginPan = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    let anchorOffsetKm = layerOffsetKm;
    if (!anyClipInView) {
      // Nothing to grab, so bring the sequence to the pointer (its start
      // lands under the cursor) and let the drag carry on from there.
      const rect = containerRef.current!.getBoundingClientRect();
      const usableWidthPx = rect.width * (1 - 2 * marginFraction);
      if (usableWidthPx > 0) {
        const fraction = Math.max(0, Math.min(1, (e.clientX - rect.left - marginFraction * rect.width) / usableWidthPx));
        anchorOffsetKm = view.startKm + fraction * viewSpan;
        onLayerOffsetChange(anchorOffsetKm);
      }
    }
    panRef.current = { anchorClientX: e.clientX, anchorOffsetKm };
  };
  const continuePan = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan) return;
    const rect = containerRef.current!.getBoundingClientRect();
    const usableWidthPx = rect.width * (1 - 2 * marginFraction);
    if (usableWidthPx <= 0) return;
    const deltaKm = ((e.clientX - pan.anchorClientX) / usableWidthPx) * viewSpan;
    onLayerOffsetChange(pan.anchorOffsetKm + deltaKm);
  };
  const endPan = () => {
    panRef.current = null;
  };

  // The container (and its ResizeObserver) must exist from the first render,
  // even with nothing imported: if the ref were only attached once a route
  // arrived, the observer effect above would run against null and never
  // observe, leaving the margin at 0 and this track misaligned with the
  // reference chart's km axis.
  if (routes.length === 0) {
    return (
      <div
        ref={containerRef}
        className={cn(
          "text-muted-foreground flex items-center justify-center rounded-md border border-dashed text-center text-xs",
          className,
        )}
      >
        Import a route above to see it here, laid out against the reference route
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={beginPan}
      onPointerMove={continuePan}
      onPointerUp={endPan}
      onPointerCancel={endPan}
      className={cn("relative touch-none cursor-grab overflow-hidden active:cursor-grabbing", className)}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
        {placed.map((p, i) => {
          const palette = CLIP_PALETTE[i % CLIP_PALETTE.length];
          return (
            <path
              key={p.route.id}
              d={clipPath(p)}
              vectorEffect="non-scaling-stroke"
              className={cn("stroke-2", palette.stroke, palette.fill)}
            />
          );
        })}
      </svg>
      {!anyClipInView && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center">
          <span className="bg-background/85 text-muted-foreground rounded px-2 py-0.5 text-xs">
            Imported route is outside this view — click or drag here to bring it back
          </span>
        </div>
      )}
    </div>
  );
}
