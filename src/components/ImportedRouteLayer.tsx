"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HANDLE_MARGIN_PX } from "@/components/RouteElevationSelector";
import { ClipBadge } from "@/components/ImportedRouteComparisonPanel";
import {
  placeImportedRoutes,
  type CascadeGhost,
  type ImportedRoute,
  type PlacedImportedRoute,
} from "@/lib/importedRoute";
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
  // Where each import's effort lands on the reference chart; dotted connectors
  // join these to the clip cards below.
  spans?: { id: string; startKm: number; endKm: number }[];
  // Muted repeats of the imports after the real ones (the cascade); drawn only.
  ghosts?: CascadeGhost[];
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
  spans = [],
  ghosts = [],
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

  const marginFraction =
    containerWidthPx > 0
      ? Math.min(0.49, HANDLE_MARGIN_PX / containerWidthPx)
      : 0;
  const viewSpan = view.endKm - view.startKm;

  const kmToPct = (km: number): number =>
    viewSpan === 0
      ? marginFraction * 100
      : (marginFraction +
          ((km - view.startKm) / viewSpan) * (1 - 2 * marginFraction)) *
        100;

  const placed = useMemo(
    () => placeImportedRoutes(routes, layerOffsetKm),
    [routes, layerOffsetKm],
  );

  const CURVE_TOP = 42;
  const CURVE_BOTTOM = 94;
  const clipPath = (p: PlacedImportedRoute): string => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const pt of p.route.profile) {
      if (pt.elevationM < lo) lo = pt.elevationM;
      if (pt.elevationM > hi) hi = pt.elevationM;
    }
    const range = hi - lo || 1;
    const toXY = (km: number, elevationM: number): [number, number] => [
      kmToPct(km),
      CURVE_BOTTOM - ((elevationM - lo) / range) * (CURVE_BOTTOM - CURVE_TOP),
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
  const anyClipInView = placed.some(
    (p) => p.endKm >= view.startKm && p.startKm <= view.endKm,
  );

  const beginPan = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    let anchorOffsetKm = layerOffsetKm;
    if (!anyClipInView) {
      // Nothing to grab, so bring the sequence to the pointer (its start
      // lands under the cursor) and let the drag carry on from there.
      const rect = containerRef.current!.getBoundingClientRect();
      const usableWidthPx = rect.width * (1 - 2 * marginFraction);
      if (usableWidthPx > 0) {
        const fraction = Math.max(
          0,
          Math.min(
            1,
            (e.clientX - rect.left - marginFraction * rect.width) /
              usableWidthPx,
          ),
        );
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
    const deltaKm =
      ((e.clientX - pan.anchorClientX) / usableWidthPx) * viewSpan;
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
        Import a route above to see it here, laid out against the reference
        route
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
      className={cn(
        "relative touch-none cursor-grab active:cursor-grabbing",
        className,
      )}
    >
      {/* Dotted connectors from each span's edges on the chart above down to
          the matching clip card's edges. */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-full h-8 w-full max-sm:h-6 overflow-visible"
      >
        {ghosts.map((g, gi) => {
          const hex = CLIP_PALETTE[g.sourceIndex % CLIP_PALETTE.length].hex;
          return (
            <g key={`ghost-conn-${gi}`} opacity={0.45}>
              <polygon
                points={`${kmToPct(g.refStartKm)},0 ${kmToPct(g.refEndKm)},0 ${kmToPct(g.endKm)},100 ${kmToPct(g.startKm)},100`}
                style={{ fill: `color-mix(in srgb, ${hex} var(--clip-band-mix), transparent)` }}
              />
              {[
                [g.refStartKm, g.startKm],
                [g.refEndKm, g.endKm],
              ].map(([from, to], k) => (
                <line
                  key={k}
                  x1={kmToPct(from)}
                  y1={0}
                  x2={kmToPct(to)}
                  y2={100}
                  stroke={hex}
                  strokeWidth={1.5}
                  strokeDasharray="2 3"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          );
        })}
        {placed.flatMap((p, i) => {
          const span = spans.find((sp) => sp.id === p.route.id);
          if (!span) return [];
          const hex = CLIP_PALETTE[i % CLIP_PALETTE.length].hex;
          const band = (
            <polygon
              key={`${p.route.id}-band`}
              points={`${kmToPct(span.startKm)},0 ${kmToPct(span.endKm)},0 ${kmToPct(p.endKm)},100 ${kmToPct(p.startKm)},100`}
              style={{
                fill: `color-mix(in srgb, ${hex} var(--clip-band-mix), transparent)`,
              }}
            />
          );
          return [
            band,
            ...[
              [span.startKm, p.startKm],
              [span.endKm, p.endKm],
            ].map(([from, to], k) => (
              <line
                key={`${p.route.id}-${k}`}
                x1={kmToPct(from)}
                y1={0}
                x2={kmToPct(to)}
                y2={100}
                stroke={hex}
                strokeWidth={1.5}
                strokeDasharray="2 3"
                vectorEffect="non-scaling-stroke"
              />
            )),
          ];
        })}
      </svg>
      <div className="absolute inset-0 overflow-hidden rounded-md">
        {/* Each clip is a bordered card in its colour. */}
        {placed.map((p, i) => {
          const hex = CLIP_PALETTE[i % CLIP_PALETTE.length].hex;
          const left = kmToPct(p.startKm);
          return (
            <div
              key={`card-${p.route.id}`}
              aria-hidden
              className="pointer-events-none absolute inset-y-0 rounded-md border-[1.5px]"
              style={{
                left: `${left}%`,
                width: `${Math.max(kmToPct(p.endKm) - left, 0)}%`,
                borderColor: hex,
                backgroundColor: `color-mix(in srgb, ${hex} var(--clip-card-mix), var(--muted))`,
              }}
            />
          );
        })}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {placed.map((p, i) => {
            const palette = CLIP_PALETTE[i % CLIP_PALETTE.length];
            return (
              <path
                key={p.route.id}
                d={clipPath(p)}
                vectorEffect="non-scaling-stroke"
                strokeWidth={2}
                stroke={palette.hex}
                style={{
                  fill: `color-mix(in srgb, ${palette.hex} var(--clip-fill-mix), transparent)`,
                }}
              />
            );
          })}
        </svg>
        {/* The cascade: muted copies of the imports' own colours. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40">
          {ghosts.map((g, gi) => {
            const hex = CLIP_PALETTE[g.sourceIndex % CLIP_PALETTE.length].hex;
            const left = kmToPct(g.startKm);
            return (
              <div
                key={`ghost-card-${gi}`}
                className="absolute inset-y-0 rounded-md border-[1.5px] border-dashed"
                style={{
                  left: `${left}%`,
                  width: `${Math.max(kmToPct(g.endKm) - left, 0)}%`,
                  borderColor: hex,
                  backgroundColor: `color-mix(in srgb, ${hex} var(--clip-card-mix), var(--muted))`,
                }}
              />
            );
          })}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            {ghosts.map((g, gi) => {
              const hex = CLIP_PALETTE[g.sourceIndex % CLIP_PALETTE.length].hex;
              return (
                <path
                  key={`ghost-${gi}`}
                  d={clipPath(g)}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={2}
                  stroke={hex}
                  style={{ fill: `color-mix(in srgb, ${hex} var(--clip-fill-mix), transparent)` }}
                />
              );
            })}
          </svg>
          {ghosts.map((g, gi) => {
            const left = kmToPct(g.startKm);
            return (
              <span
                key={`ghost-label-${gi}`}
                className="text-foreground absolute top-1.5 overflow-hidden px-1.5 text-xs font-semibold whitespace-nowrap"
                style={{ left: `${left}%`, width: `${Math.max(kmToPct(g.endKm) - left, 0)}%` }}
              >
                ×{g.copyIndex + 1}
              </span>
            );
          })}
        </div>
        {/* Empty remainder: where nothing has been imported yet. */}
        {(() => {
          const lastEnd = ghosts.length
            ? ghosts[ghosts.length - 1].endKm
            : placed.length
              ? placed[placed.length - 1].endKm
              : view.startKm;
          const left = Math.min(100, kmToPct(Math.max(lastEnd, view.startKm)));
          const right = kmToPct(view.endKm);
          return right - left > 1 ? (
            <div
              aria-hidden
              className="border-border bg-muted/60 pointer-events-none absolute inset-y-0 rounded-md border-2 border-dashed"
              style={{ left: `${left}%`, width: `${right - left}%` }}
            />
          ) : null;
        })()}
        {placed.map((p, i) => {
          const left = kmToPct(p.startKm);
          const width = kmToPct(p.endKm) - left;
          return (
            <div
              key={p.route.id}
              className="text-foreground pointer-events-none absolute top-1.5 flex items-center gap-1.5 overflow-hidden px-1.5 text-sm font-semibold"
              style={{ left: `${left}%`, width: `${Math.max(width, 0)}%` }}
            >
              <ClipBadge index={i} />
              <span className="truncate">{p.route.name}</span>
            </div>
          );
        })}
      </div>
      {!anyClipInView && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center">
          <span className="bg-background/85 text-muted-foreground rounded px-2 py-0.5 text-xs">
            Imported route is outside this view — click or drag here to bring it
            back
          </span>
        </div>
      )}
    </div>
  );
}
