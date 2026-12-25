"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { indexAtKm } from "@/lib/routeProfile";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { elevationAtKm } from "@/lib/routeSegmentStats";
import { formatDistance, formatElevation, toUnit, type Unit } from "@/lib/format";
import { CLIP_PALETTE } from "@/lib/clipPalette";
import type { ImportedRouteSpan } from "@/lib/importedRoute";
import { cn } from "@/lib/utils";

// Downsampled for the visual line only — every stat is computed separately
// from the full-resolution profile (see src/lib/routeSegmentStats.ts), so
// this only affects rendering smoothness/performance, never accuracy. Applied
// to the *visible* slice only, so zooming in reveals real detail instead of
// stretching a whole-route downsample.
const TARGET_RENDER_POINTS = 900;

const CHART_WIDTH = 1200;
const CHART_HEIGHT = 220;
// Just enough headroom to keep the line's stroke from clipping at the very
// top/bottom of the viewBox — kept small so the terrain fills the selection
// window edge-to-edge instead of floating in a blank margin.
const PAD_Y = 3;

// Reserved on each side, in real screen pixels, so a drag handle is never
// half-clipped by the container's edge. Converted to a fraction of the
// container's *actual measured width* (via ResizeObserver below) so the SVG
// (drawn in viewBox units), the handle/highlight positions (CSS %), and the
// pointer-to-km math all share one coordinate transform — previously these
// only coincidentally agreed at the horizontal midpoint and drifted apart
// toward the edges.
export const HANDLE_MARGIN_PX = 10;

// The selection frame's border is much thicker on the sides (the handle
// bars) than top/bottom (the thin bracket line). A browser derives each
// corner's *inner* curve by subtracting the border thickness from the
// shared radius, per axis — so a single small radius (e.g. 6px) leaves
// nothing left over once a 12px side border is subtracted, and the inside
// of the window ends up sharp even though the outside looks rounded. Giving
// the radius its own value per axis (wider horizontally than vertically,
// matching how much thicker the sides are than the top/bottom) leaves
// enough budget on both axes for the *inside* to curve too, not just the
// outside.
const HANDLE_BORDER_PX = 2;
const FRAME_BORDER_PX = 2;
const INNER_CORNER_RADIUS_PX = 2;
const FRAME_CORNER_RADIUS = `${INNER_CORNER_RADIUS_PX + HANDLE_BORDER_PX}px / ${INNER_CORNER_RADIUS_PX + FRAME_BORDER_PX}px`;

// Timeline-style zoom: the chart shows a *view* window of the route,
// separate from the selection. MIN_VIEW_KM is ~12 profile samples (40m
// apart), about as far in as there's still a line worth looking at.
const MIN_VIEW_KM = 0.5;
// Per wheel pixel; ctrl+wheel on a mouse (~100px/notch) zooms ~22% a notch,
// and trackpad pinch (small ctrl+wheel deltas) zooms smoothly.
const ZOOM_SENSITIVITY = 0.002;
// When one side of the selection is out of view, the frame is parked just
// past that edge (and clipped by the container) instead of positioned at its
// true %, which at deep zoom would be millions of px wide.
const FRAME_OVERSHOOT_PCT = 10;

// Target on-screen gap between labelled ruler ticks; the actual step is
// rounded to a "nice" 1/2/5 × 10ⁿ km so labels read like a timeline ruler.
const RULER_LABEL_SPACING_PX = 80;

// Keyboard nudges for the handles: arrows move by the fine step, Shift+arrow
// or PageUp/PageDown by the coarse one.
const KEY_STEP_KM = 0.1;
const KEY_STEP_COARSE_KM = 1;

// Extra invisible hit area on each side of a handle's 12px visible bar, so
// the touch target is ~32px wide without making the handle look any bigger.
const HANDLE_HIT_CLASS = "before:absolute before:inset-y-0 before:-inset-x-2.5 before:content-['']";
const HANDLE_FOCUS_CLASS = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

interface ViewRange {
  startKm: number;
  endKm: number;
}

function clampView(startKm: number, spanKm: number, totalKm: number): ViewRange {
  const span = Math.max(Math.min(MIN_VIEW_KM, totalKm), Math.min(totalKm, spanKm));
  const start = Math.max(0, Math.min(totalKm - span, startKm));
  return { startKm: start, endKm: start + span };
}

function buildChartGeometry(route: ReferenceRoute, view: ViewRange, marginFraction: number) {
  const points = route.profile;
  // One sample past each edge so the line runs all the way to the borders.
  const first = indexAtKm(route.profileKm, view.startKm);
  const last = Math.min(points.length - 1, indexAtKm(route.profileKm, view.endKm) + 1);
  const visible = points.slice(first, last + 1);
  const stride = Math.max(1, Math.floor(visible.length / TARGET_RENDER_POINTS));
  const sampled = visible.filter((_, i) => i % stride === 0 || i === visible.length - 1);

  // Y rescales to what's in view (full resolution, not just the sampled
  // points), so small climbs stay readable when zoomed in.
  let minEle = Infinity;
  let maxEle = -Infinity;
  for (const p of visible) {
    if (p.elevationM < minEle) minEle = p.elevationM;
    if (p.elevationM > maxEle) maxEle = p.elevationM;
  }
  const eleSpan = maxEle - minEle || 1;
  const innerH = CHART_HEIGHT - PAD_Y * 2;
  const marginVB = CHART_WIDTH * marginFraction;
  const usableW = CHART_WIDTH - marginVB * 2;
  const viewSpan = view.endKm - view.startKm;

  const toXY = (km: number, elevationM: number): [number, number] => [
    viewSpan === 0 ? marginVB : marginVB + ((km - view.startKm) / viewSpan) * usableW,
    PAD_Y + innerH - ((elevationM - minEle) / eleSpan) * innerH,
  ];

  const linePath = sampled.map((p, i) => `${i === 0 ? "M" : "L"}${toXY(p.km, p.elevationM).join(",")}`).join(" ");
  const [firstX] = toXY(sampled[0].km, sampled[0].elevationM);
  const [lastX] = toXY(sampled[sampled.length - 1].km, sampled[sampled.length - 1].elevationM);
  const areaPath = `${linePath} L${lastX},${PAD_Y + innerH} L${firstX},${PAD_Y + innerH} Z`;

  // The same area cut into runs of similar steepness, for the slope-coloured fill.
  const baseY = PAD_Y + innerH;
  const slopeRuns: { d: string; step: number }[] = [];
  let run: { pts: [number, number][]; step: number } | null = null;
  const flush = () => {
    if (!run || run.pts.length < 2) return;
    const top = run.pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");
    const last = run.pts[run.pts.length - 1][0];
    slopeRuns.push({ d: `${top} L${last},${baseY} L${run.pts[0][0]},${baseY} Z`, step: run.step });
  };
  sampled.forEach((p, i) => {
    const xy = toXY(p.km, p.elevationM);
    if (i === 0) {
      run = { pts: [xy], step: -1 };
      return;
    }
    const step = slopeStep(p.gradientPercent);
    if (run && run.step === -1) run.step = step;
    if (run && run.step !== step) {
      flush();
      run = { pts: [run.pts[run.pts.length - 1], xy], step };
    } else run?.pts.push(xy);
  });
  flush();

  return { linePath, areaPath, slopeRuns, minEle, maxEle };
}

// Steepness (either direction) to the four-step slope ramp tokens: slope-1
// is flat, slope-4 (the accent) is 9% and steeper.
function slopeStep(gradientPercent: number): 0 | 1 | 2 | 3 {
  const g = Math.abs(gradientPercent);
  return g < 3 ? 0 : g < 6 ? 1 : g < 9 ? 2 : 3;
}
const SLOPE_FILL = ["fill-slope-1", "fill-slope-2", "fill-slope-3", "fill-slope-4"] as const;

interface RulerTick {
  km: number;
  major: boolean;
  label?: string;
}

// Ticks for the visible range: labelled majors on a nice step sized so they
// land ~RULER_LABEL_SPACING_PX apart, plus unlabelled minors between them.
// Generated by integer index (not repeated addition) so float drift can't
// skip or double a tick. Steps are chosen in the *display* unit, so a miles
// ruler reads 5 / 10 / 15 mi rather than converted km marks.
function buildRulerTicks(view: ViewRange, usableWidthPx: number, unit: Unit): RulerTick[] {
  const perKm = toUnit(1, unit);
  const viewStart = view.startKm * perKm;
  const viewEnd = view.endKm * perKm;
  const span = viewEnd - viewStart;
  if (usableWidthPx <= 0 || span <= 0) return [];

  const rawStep = (span * RULER_LABEL_SPACING_PX) / usableWidthPx;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const mantissa = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = mantissa * magnitude;
  const minorPerMajor = mantissa === 2 ? 4 : 5;
  const minorStep = step / minorPerMajor;
  const decimals = step >= 1 ? 0 : Math.ceil(-Math.log10(step));

  const ticks: RulerTick[] = [];
  const first = Math.ceil(viewStart / minorStep);
  const last = Math.floor(viewEnd / minorStep);
  for (let i = first; i <= last; i++) {
    const value = i * minorStep;
    const major = i % minorPerMajor === 0;
    ticks.push({
      km: value / perKm,
      major,
      label: major
        ? `${value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${unit}`
        : undefined,
    });
  }
  return ticks;
}

// Zoom controls for the chart's *view* (not the selection), driven by the
// route tool's toolbar buttons — the wheel/pinch gestures remain, but aren't
// discoverable on their own.
export interface RouteChartHandle {
  zoomBy: (factor: number) => void; // < 1 zooms in, > 1 zooms out, around the view's center
  showRange: (startKm: number, endKm: number) => void; // frame a range with a little padding
  reset: () => void; // back to the whole route
}

// Share of the framed range added on each side by showRange.
const SHOW_RANGE_PADDING = 0.08;

export interface RouteElevationSelectorProps {
  route: ReferenceRoute;
  startKm: number;
  endKm: number;
  totalKm: number;
  onRangeChange: (next: { startKm: number; endKm: number }) => void;
  className?: string;
  ref?: React.Ref<RouteChartHandle>;
  unit?: Unit;
  // The km under the mouse (null when not hovering), so the map can mark
  // the same spot on the route.
  onHoverKm?: (km: number | null) => void;
  // The chart's current pan/zoom window, so a sibling "layer" row (an
  // imported route's own elevation trace) can stay pixel-aligned to this
  // chart's km axis without duplicating its pan/zoom state.
  onViewChange?: (view: { startKm: number; endKm: number }) => void;
  // The stretch of this route each imported clip converts to (see
  // importedSequenceSpans), in clip order — tinted with the clip's own color
  // so it's clear which part of the reference the imported effort covers.
  importedSpans?: ImportedRouteSpan[];
  // The cascade's repeats of those spans, drawn as muted washes in the same colours.
  ghostSpans?: { startKm: number; endKm: number; sourceIndex: number }[];
  // Classes for the chart area itself (its height); the root also holds the
  // optional `below` row and the distance ruler.
  chartClassName?: string;
  // A row between the chart and the ruler, e.g. the imports track. It shares
  // the chart's km axis because it sits in the same container.
  below?: React.ReactNode;
}

// Evenly spaced, round elevation ticks inside [lo, hi] (in display units).
function niceTicks(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [Math.round(lo)];
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((st) => st >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

type DragHandle = "start" | "end" | "move" | null;

// Reference point captured at the start of a "move whole window" drag, so
// the drag tracks by delta from where the user grabbed it (the point under
// the cursor stays under the cursor) instead of snapping to the cursor.
interface MoveDragState {
  startKm: number;
  endKm: number;
  anchorKm: number;
}

// One finger/mouse dragging the chart background pans the view.
interface PanState {
  pointerId: number;
  startClientX: number;
  view: ViewRange;
}

// Two-finger pinch: the km under the fingers' starting midpoint stays under
// their current midpoint while the span scales with the finger distance.
interface PinchState {
  initialDist: number;
  anchorKm: number;
  view: ViewRange;
}

export default function RouteElevationSelector({
  route,
  startKm,
  endKm,
  totalKm,
  onRangeChange,
  className,
  ref,
  unit = "km",
  onHoverKm,
  onViewChange,
  importedSpans,
  ghostSpans,
  chartClassName,
  below,
}: RouteElevationSelectorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<DragHandle>(null);
  const moveDragRef = useRef<MoveDragState | null>(null);
  const pointersRef = useRef(new Map<number, number>());
  const panRef = useRef<PanState | null>(null);
  const pinchRef = useRef<PinchState | null>(null);
  const [containerWidthPx, setContainerWidthPx] = useState(0);
  const [view, setView] = useState<ViewRange>({ startKm: 0, endKm: totalKm });
  const [hoverKm, setHoverKm] = useState<number | null>(null);

  useEffect(() => {
    onViewChange?.(view);
    // Only the view itself should trigger this — onViewChange is expected to
    // be a fresh closure each render, same as onRangeChange elsewhere here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (factor) =>
        setView((v) => {
          const span = (v.endKm - v.startKm) * factor;
          const center = (v.startKm + v.endKm) / 2;
          return clampView(center - span / 2, span, totalKm);
        }),
      showRange: (start, end) => {
        const pad = Math.abs(end - start) * SHOW_RANGE_PADDING;
        const lo = Math.min(start, end) - pad;
        setView(clampView(lo, Math.abs(end - start) + pad * 2, totalKm));
      },
      reset: () => setView({ startKm: 0, endKm: totalKm }),
    }),
    [totalKm],
  );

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

  // Capped at 0.49 so a very narrow container can't invert start/end.
  const marginFraction = containerWidthPx > 0 ? Math.min(0.49, HANDLE_MARGIN_PX / containerWidthPx) : 0;

  const { linePath, slopeRuns, minEle, maxEle } = useMemo(
    () => buildChartGeometry(route, view, marginFraction),
    [route, view, marginFraction],
  );

  const viewSpan = view.endKm - view.startKm;

  // Elevation gridlines and labels, in the unit's elevation scale (m or ft).
  const eleScale = unit === "mi" ? 3.28084 : 1;
  const yTicks = niceTicks(minEle * eleScale, maxEle * eleScale).map((v) => {
    const m = v / eleScale;
    const innerH = CHART_HEIGHT - PAD_Y * 2;
    const yPct = ((PAD_Y + innerH - ((m - minEle) / (maxEle - minEle || 1)) * innerH) / CHART_HEIGHT) * 100;
    return { label: Math.round(v).toLocaleString("en-US"), yPct };
  });

  const kmToPct = (km: number): number =>
    viewSpan === 0
      ? marginFraction * 100
      : (marginFraction + ((km - view.startKm) / viewSpan) * (1 - 2 * marginFraction)) * 100;

  // Where clientX falls across the usable (margin-excluded) chart width, 0..1.
  const fractionAtClientX = (clientX: number, rect: DOMRect, margin: number): number => {
    if (rect.width === 0) return 0;
    const fraction = (clientX - rect.left) / rect.width;
    return Math.max(0, Math.min(1, (fraction - margin) / (1 - 2 * margin)));
  };

  const kmAtClientX = (clientX: number): number => {
    const rect = containerRef.current!.getBoundingClientRect();
    return view.startKm + fractionAtClientX(clientX, rect, marginFraction) * viewSpan;
  };

  // Wheel/trackpad: ctrl/⌘+wheel (which is also how browsers report a
  // trackpad pinch) zooms around the cursor; anything else pans, like an
  // editing timeline. Native listener because React's onWheel is passive and
  // can't preventDefault the browser's own page zoom.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      const rect = el.getBoundingClientRect();
      const usableWidthPx = rect.width * (1 - 2 * marginFraction);
      if (usableWidthPx <= 0) return;

      if (e.ctrlKey || e.metaKey) {
        const frac = fractionAtClientX(e.clientX, rect, marginFraction);
        setView((v) => {
          const span = v.endKm - v.startKm;
          const anchorKm = v.startKm + frac * span;
          const nextSpan = span * Math.exp(dy * ZOOM_SENSITIVITY);
          return clampView(anchorKm - frac * nextSpan, nextSpan, totalKm);
        });
        return;
      }

      const deltaPx = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      setView((v) => {
        const span = v.endKm - v.startKm;
        return clampView(v.startKm + (deltaPx / usableWidthPx) * span, span, totalKm);
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [marginFraction, totalKm]);

  // A single stable handler (rather than a per-handle closure factory) that
  // reads which handle was grabbed from the element's own data attribute.
  const beginDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    // A second finger landing on a handle starts a pinch, not a drag.
    if (pinchRef.current) return;
    const handle = e.currentTarget.dataset.handle as "start" | "end" | "move";
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = handle;
    if (handle === "move") {
      moveDragRef.current = { startKm, endKm, anchorKm: kmAtClientX(e.clientX) };
    }
  };

  const continueDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const handle = draggingRef.current;
    if (!handle) return;

    if (handle === "move") {
      const move = moveDragRef.current;
      if (!move) return;
      const deltaKm = kmAtClientX(e.clientX) - move.anchorKm;
      const width = move.endKm - move.startKm;
      const maxStart = Math.max(0, totalKm - width);
      const newStart = Math.max(0, Math.min(maxStart, move.startKm + deltaKm));
      onRangeChange({ startKm: newStart, endKm: newStart + width });
      return;
    }

    const km = kmAtClientX(e.clientX);
    if (handle === "start") onRangeChange({ startKm: Math.min(km, endKm), endKm });
    else onRangeChange({ startKm, endKm: Math.max(km, startKm) });
  };

  // Arrow/PageUp/PageDown/Home/End on a focused handle, per the WAI-ARIA
  // slider pattern — the pointer-only drag was the only way in before.
  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const handle = e.currentTarget.dataset.handle as "start" | "end";
    const current = handle === "start" ? startKm : endKm;
    const coarse = e.shiftKey ? KEY_STEP_COARSE_KM : KEY_STEP_KM;
    let next: number;
    switch (e.key) {
      case "ArrowLeft":
      case "ArrowDown":
        next = current - coarse;
        break;
      case "ArrowRight":
      case "ArrowUp":
        next = current + coarse;
        break;
      case "PageDown":
        next = current - KEY_STEP_COARSE_KM;
        break;
      case "PageUp":
        next = current + KEY_STEP_COARSE_KM;
        break;
      case "Home":
        next = handle === "start" ? 0 : startKm;
        break;
      case "End":
        next = handle === "start" ? endKm : totalKm;
        break;
      default:
        return;
    }
    e.preventDefault();
    if (handle === "start") onRangeChange({ startKm: Math.max(0, Math.min(next, endKm)), endKm });
    else onRangeChange({ startKm, endKm: Math.min(totalKm, Math.max(next, startKm)) });
  };

  const endDrag = () => {
    draggingRef.current = null;
    moveDragRef.current = null;
  };

  // Capture-phase pointer tracking on the container sees every pointer —
  // including ones a handle has captured, since their events still propagate
  // through here — so a second finger anywhere turns into a pinch.
  const trackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    pointers.set(e.pointerId, e.clientX);
    if (pointers.size !== 2) return;

    endDrag();
    panRef.current = null;
    const [a, b] = [...pointers.values()];
    pinchRef.current = {
      initialDist: Math.max(1, Math.abs(a - b)),
      anchorKm: kmAtClientX((a + b) / 2),
      view,
    };
  };

  const trackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, e.clientX);

    const rect = containerRef.current!.getBoundingClientRect();
    const usableWidthPx = rect.width * (1 - 2 * marginFraction);
    if (usableWidthPx <= 0) return;

    const pinch = pinchRef.current;
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.max(1, Math.abs(a - b));
      const span = (pinch.view.endKm - pinch.view.startKm) * (pinch.initialDist / dist);
      const frac = fractionAtClientX((a + b) / 2, rect, marginFraction);
      setView(clampView(pinch.anchorKm - frac * span, span, totalKm));
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === e.pointerId) {
      const span = pan.view.endKm - pan.view.startKm;
      const deltaKm = ((pan.startClientX - e.clientX) / usableWidthPx) * span;
      setView(clampView(pan.view.startKm + deltaKm, span, totalKm));
    }
  };

  const trackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchRef.current = null;
    if (panRef.current?.pointerId === e.pointerId) panRef.current = null;
  };

  // Bubble-phase: only reached for presses on the chart itself, not on a
  // handle/frame (those are checked by target so their drags stay theirs).
  const beginPan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current || (e.target as HTMLElement).closest("[data-handle]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panRef.current = { pointerId: e.pointerId, startClientX: e.clientX, view };
  };

  const startPct = kmToPct(startKm);
  const endPct = kmToPct(endKm);
  const clampPct = (pct: number) => Math.max(0, Math.min(100, pct));
  const frameLeftPct = Math.max(-FRAME_OVERSHOOT_PCT, startPct);
  const frameRightPct = Math.min(100 + FRAME_OVERSHOOT_PCT, endPct);
  const startInView = startKm >= view.startKm && startKm <= view.endKm;
  const endInView = endKm >= view.startKm && endKm <= view.endKm;
  const selectionInView = endKm >= view.startKm && startKm <= view.endKm;
  const rulerTicks = buildRulerTicks(view, containerWidthPx * (1 - 2 * marginFraction), unit);
  // Spans keep their clip index (for color) even when scrolled out of view.
  // The import mock drops the selection window: the span tints take over.
  const showSelection = !(importedSpans && importedSpans.length > 0);
  const visibleSpans = (importedSpans ?? [])
    .map((span, i) => ({
      span,
      index: i,
      palette: CLIP_PALETTE[i % CLIP_PALETTE.length],
      leftPct: clampPct(kmToPct(span.startKm)),
      rightPct: clampPct(kmToPct(span.endKm)),
    }))
    .filter(({ span }) => span.endKm >= view.startKm && span.startKm <= view.endKm);

  const visibleGhosts = (ghostSpans ?? [])
    .map((g) => ({
      g,
      palette: CLIP_PALETTE[g.sourceIndex % CLIP_PALETTE.length],
      leftPct: clampPct(kmToPct(g.startKm)),
      rightPct: clampPct(kmToPct(g.endKm)),
    }))
    .filter(({ g }) => g.endKm >= view.startKm && g.startKm <= view.endKm);

  // Mouse-hover crosshair: distance + elevation at the cursor, mirrored as a
  // dot on the map (onHoverKm). Mouse only — on touch every contact is a
  // drag or pan — and hidden while dragging or panning.
  const updateHover = (km: number | null) => {
    setHoverKm(km);
    onHoverKm?.(km);
  };
  const trackHover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || draggingRef.current || panRef.current) {
      if (hoverKm !== null) updateHover(null);
      return;
    }
    updateHover(kmAtClientX(e.clientX));
  };

  let crosshair: React.ReactNode = null;
  if (hoverKm !== null && hoverKm >= view.startKm && hoverKm <= view.endKm) {
    const ele = elevationAtKm(route, hoverKm);
    const grade = route.profile[Math.min(route.profile.length - 1, indexAtKm(route.profileKm, hoverKm) + 1)]?.gradientPercent ?? 0;
    const innerH = CHART_HEIGHT - PAD_Y * 2;
    const yPct = ((PAD_Y + innerH - ((ele - minEle) / (maxEle - minEle || 1)) * innerH) / CHART_HEIGHT) * 100;
    const xPct = kmToPct(hoverKm);
    crosshair = (
      <div className="pointer-events-none absolute inset-y-0 z-20" style={{ left: `${xPct}%` }} aria-hidden>
        <div className="bg-foreground/50 absolute inset-y-0 w-px" />
        <div
          className="bg-background border-foreground absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          style={{ top: `${yPct}%`, left: 0.5 }}
        />
        {/* Flips to the left of the line near the right edge. */}
        <div
          className={cn(
            "bg-foreground text-background absolute top-1 rounded px-1.5 py-0.5 text-2xs font-medium whitespace-nowrap tabular-nums",
            xPct > 70 ? "right-1.5" : "left-1.5",
          )}
        >
          {formatDistance(hoverKm, unit)} · {formatElevation(ele, unit)}
          {route.hasElevation && ` · ${grade >= 0 ? "+" : "−"}${Math.abs(grade).toFixed(1)}%`}
        </div>
      </div>
    );
  }

  return (
    // The container (whose width every km<->px conversion measures) holds the
    // chart area and the ruler strip under it; both share its full width, so
    // the same kmToPct lines ticks up with the terrain and the handles.
    // Pointer handlers live here so dragging the ruler pans too.
    <div
      ref={containerRef}
      className={cn("ml-12 flex touch-none select-none flex-col [clip-path:inset(0_0_0_-3rem)]", className)}
      onPointerDownCapture={trackPointerDown}
      onPointerMoveCapture={trackPointerMove}
      onPointerUpCapture={trackPointerUp}
      onPointerCancelCapture={trackPointerUp}
      onPointerDown={beginPan}
      onPointerMove={trackHover}
      onPointerLeave={() => updateHover(null)}
    >
      <div className={cn("relative min-h-0", chartClassName ?? "flex-1")}>
        {yTicks.map((t) => (
          <div key={t.label} aria-hidden className="border-[color:var(--grid)] pointer-events-none absolute inset-x-0 border-t" style={{ top: `${t.yPct}%` }}>
            <span className="font-display text-muted-foreground absolute right-full mr-2 -translate-y-1/2 text-xs tabular-nums">{t.label}</span>
          </div>
        ))}
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          role="img"
          aria-label={`Elevation profile from km ${Math.round(view.startKm)} to ${Math.round(view.endKm)}, ranging from ${Math.round(minEle)} to ${Math.round(maxEle)} meters`}
        >
          {slopeRuns.map((r, i) => (
            <path key={i} d={r.d} className={SLOPE_FILL[r.step]} />
          ))}
          <path d={linePath} className="stroke-foreground fill-none stroke-[1.5]" vectorEffect="non-scaling-stroke" />
          {/* The selection reads as a tinted window over the chart. */}
          {showSelection && <rect
            x={(clampPct(startPct) / 100) * CHART_WIDTH}
            y={0}
            width={((clampPct(endPct) - clampPct(startPct)) / 100) * CHART_WIDTH}
            height={CHART_HEIGHT}
            className="fill-primary/15"
          />}
        </svg>

        {/* Converted span of each imported clip: tinted wash plus a solid
            baseline bar in the clip's color. Purely visual and below the
            selection frame/handles, so it never intercepts their drags. */}
        {visibleGhosts.map(({ g, palette, leftPct, rightPct }, i) => (
          <div
            key={`ghost-${i}`}
            aria-hidden
            className={cn("pointer-events-none absolute inset-y-0 opacity-45", palette.span)}
            style={{ left: `${leftPct}%`, width: `${rightPct - leftPct}%` }}
          >
            <div className={cn("absolute inset-x-0 top-0 h-0.5", palette.dot)} />
            <div className={cn("absolute inset-x-0 bottom-0 h-0.5", palette.dot)} />
          </div>
        ))}
        {visibleSpans.map(({ span, index, palette, leftPct, rightPct }) => (
          <div
            key={span.id}
            aria-hidden
            className={cn("pointer-events-none absolute inset-y-0", palette.span)}
            style={{ left: `${leftPct}%`, width: `${rightPct - leftPct}%` }}
          >
            <div className={cn("absolute inset-x-0 top-0 h-1", palette.dot)} />
            <div className={cn("absolute inset-x-0 bottom-0 h-1", palette.dot)} />
            <div className={cn("text-2xs absolute top-2 left-1.5 flex size-[18px] items-center justify-center rounded-full font-bold text-black", palette.dot)}>
              {index + 1}
            </div>
          </div>
        ))}

        {/* One continuous bordered box for the whole selection outline — thin
            top/bottom, thick left/right (doubling as the handle look) — so the
            shared border-radius rounds all four corners as part of the same
            stroke. That's what makes the inner corners (thick side tapering
            into the thin top/bottom line) blend smoothly instead of looking
            like a separately-rounded handle butting into a straight line.
            This box also IS the "move whole window" drag target — grab
            anywhere inside it, away from the edge strips below, to slide the
            selection without resizing it. */}
        {showSelection && selectionInView && (
          <div
            data-handle="move"
            onPointerDown={beginDrag}
            onPointerMove={continueDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            role="button"
            aria-label="Move selection"
            className="absolute inset-y-0 cursor-grab touch-none border-primary active:cursor-grabbing"
            style={{
              left: `${frameLeftPct}%`,
              width: `${frameRightPct - frameLeftPct}%`,
              borderTopWidth: FRAME_BORDER_PX,
              borderBottomWidth: FRAME_BORDER_PX,
              borderLeftWidth: HANDLE_BORDER_PX,
              borderRightWidth: HANDLE_BORDER_PX,
              borderStyle: "solid",
              borderRadius: FRAME_CORNER_RADIUS,
            }}
          />
        )}

        {/* Invisible resize hit-areas layered exactly over the thick side
            borders above, each with its own drag behavior/cursor and a small
            grip-line mark — the visible "handle" look comes entirely from the
            box's border, not from these. Hidden while their edge is scrolled
            out of view. */}
        {showSelection && startInView && (
          <div
            data-handle="start"
            onPointerDown={beginDrag}
            onPointerMove={continueDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            role="slider"
            aria-label="Selection start"
            aria-valuemin={0}
            aria-valuemax={totalKm}
            aria-valuenow={startKm}
            aria-valuetext={`${startKm.toFixed(1)} km`}
            tabIndex={0}
            onKeyDown={onHandleKeyDown}
            className={cn(
              "absolute inset-y-0 z-10 flex w-3 touch-none cursor-ew-resize items-center justify-center",
              HANDLE_HIT_CLASS,
              HANDLE_FOCUS_CLASS,
            )}
            style={{ left: `${startPct}%` }}
          >
            <div className="bg-primary ring-card h-7 w-2 rounded-full ring-2" />
          </div>
        )}
        {showSelection && endInView && (
          <div
            data-handle="end"
            onPointerDown={beginDrag}
            onPointerMove={continueDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            role="slider"
            aria-label="Selection end"
            aria-valuemin={0}
            aria-valuemax={totalKm}
            aria-valuenow={endKm}
            aria-valuetext={`${endKm.toFixed(1)} km`}
            tabIndex={0}
            onKeyDown={onHandleKeyDown}
            className={cn(
              "absolute inset-y-0 z-10 flex w-3 -translate-x-full touch-none cursor-ew-resize items-center justify-center",
              HANDLE_HIT_CLASS,
              HANDLE_FOCUS_CLASS,
            )}
            style={{ left: `${endPct}%` }}
          >
            <div className="bg-primary ring-card h-7 w-2 rounded-full ring-2" />
          </div>
        )}
        {crosshair}
      </div>

      {below && (
        <div data-handle="below" onPointerDown={(e) => e.stopPropagation()}>
          {below}
        </div>
      )}

      {/* Distance ruler, like an editor's timecode strip: ticks hang from a
          baseline, majors labelled, with the selected range shaded so it's
          easy to read its span against the scale. */}
      <div className="relative h-5 shrink-0" aria-hidden>
        {rulerTicks.map((tick) => (
          <div key={tick.km} className="absolute top-0" style={{ left: `${kmToPct(tick.km)}%` }}>
            <div className={cn("w-px bg-muted-foreground/60", tick.major ? "h-2" : "h-1")} />
            {tick.label && (
              <span className="absolute left-0 top-2 -translate-x-1/2 whitespace-nowrap text-2xs leading-none text-muted-foreground tabular-nums">
                {tick.label}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
