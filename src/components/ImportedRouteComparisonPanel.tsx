"use client";

import { useRef, useState } from "react";
import { GripVertical, Info, Pencil, Repeat, Scissors, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import EqualEffortControl from "@/components/EqualEffortControl";
import { Input } from "@/components/ui/input";
import ShareMenu from "@/components/ShareMenu";
import type { GpxFile } from "@/lib/doc/types";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CLIP_PALETTE } from "@/lib/clipPalette";
import { formatDistance, type Unit } from "@/lib/format";
import {
  importedRouteTotalKm,
  moveImportedRoute,
  moveImportedRouteTo,
  type ImportedRoute,
  type ImportedRouteSpan,
} from "@/lib/importedRoute";
import { cn } from "@/lib/utils";

export interface ImportedRouteComparisonPanelProps {
  // The route the imports are compared against (named in what is shared).
  reference: ReferenceRoute;
  // Its file, which a share link carries, and where the imports start on it.
  file: GpxFile;
  layerOffsetKm: number;
  routes: ImportedRoute[];
  spans: ImportedRouteSpan[];
  unit: Unit;
  onRemove: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onReorder: (next: ImportedRoute[]) => void;
  // Analysis tools.
  cascadeOn: boolean;
  // How many times the set's effort fits the reference (0 when off).
  cascadeSets: number;
  onCascadeToggle: () => void;
  onFindEfficiency: (kind: "highest" | "lowest") => void;
  // False when no import boundary lies inside the route.
  canSplit: boolean;
  onSplitAtImports: () => void;
  activityType: "run" | "walk";
  onCreateEqualEffort: (count: number, activityType: "run" | "walk") => void;
  // Shown under the tools when something couldn't be done.
  notice?: string | null;
  className?: string;
}

function RenameField({
  route,
  onRename,
  onDone,
}: {
  route: ImportedRoute;
  onRename: (id: string, name: string) => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(route.name);
  // Escape unmounts the field, which can still fire blur: don't save then.
  const cancelled = useRef(false);
  const commit = () => {
    if (!cancelled.current) onRename(route.id, draft);
    onDone();
  };
  return (
    <Input
      autoFocus
      aria-label="Imported route name"
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") {
          cancelled.current = true;
          onDone();
        }
      }}
      className="h-7 min-w-0 flex-1 text-base sm:text-sm"
    />
  );
}

function efficiencyPct(mappedKm: number, rawKm: number): number | null {
  return rawKm > 0 ? Math.round((mappedKm / rawKm) * 100) : null;
}

function EfficiencyBadge({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  return (
    <span
      className={cn(
        "font-display rounded-full px-2 py-0.5 text-[13px] font-semibold tabular-nums",
        pct >= 100 ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground",
      )}
    >
      {pct}%
    </span>
  );
}

export function ClipBadge({ index, className }: { index: number; className?: string }) {
  const palette = CLIP_PALETTE[index % CLIP_PALETTE.length];
  return (
    <span
      className={cn(
        "flex size-[18px] shrink-0 items-center justify-center rounded-full text-xs font-bold text-black",
        palette.dot,
        className,
      )}
      aria-hidden
    >
      {index + 1}
    </span>
  );
}

// The main thing shown once there's something imported: each route's raw
// distance next to how far its effort would carry it on the reference
// route's own terrain (importedSequenceSpans, already cost-adjusted), plus
// the ratio between them. Replaces RouteSegmentStatsPanel in the same slot —
// see RouteTool.tsx — since the reference-segment stats it shows aren't the
// point once the comparison is available.
export default function ImportedRouteComparisonPanel({
  reference,
  file,
  layerOffsetKm,
  routes,
  spans,
  unit,
  onRemove,
  onRename,
  onReorder,
  cascadeOn,
  cascadeSets,
  onCascadeToggle,
  onFindEfficiency,
  canSplit,
  onSplitAtImports,
  activityType,
  onCreateEqualEffort,
  notice,
  className,
}: ImportedRouteComparisonPanelProps) {
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const handleRefs = useRef(new Map<string, HTMLButtonElement>());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  // Drag needs no library: while a handle is held, whichever row the pointer
  // is over is the target index. Arrow keys on a focused handle move it one
  // step, for keyboard and screen-reader users.
  const indexUnderPointer = (clientY: number): number => {
    const rects = routes.map((r) => rowRefs.current.get(r.id)?.getBoundingClientRect());
    const first = rects[0];
    const last = rects[rects.length - 1];
    // Past either end of the list, the pointer still means "first"/"last".
    if (first && clientY < first.top) return 0;
    if (last && clientY > last.bottom) return routes.length - 1;
    return rects.findIndex((rect) => rect && clientY >= rect.top && clientY <= rect.bottom);
  };
  const onHandlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingId) return;
    const target = indexUnderPointer(e.clientY);
    if (target !== -1) onReorder(moveImportedRouteTo(routes, draggingId, target));
  };
  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    const direction = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (direction === 0) return;
    e.preventDefault();
    onReorder(moveImportedRoute(routes, id, direction));
    // Re-ordering moves the row's DOM node, which can drop focus with it.
    requestAnimationFrame(() => handleRefs.current.get(id)?.focus());
  };

  const spanById = new Map(spans.map((s) => [s.id, s]));
  const totalRawKm = routes.reduce((sum, r) => sum + importedRouteTotalKm(r), 0);
  const totalMappedKm = spans.length > 0 ? spans[spans.length - 1].endKm - spans[0].startKm : 0;
  const totalPct = efficiencyPct(totalMappedKm, totalRawKm);

  return (
    <section className={cn("flex flex-col pb-3", className)} aria-label="Imported route comparison">
      <div className="mb-2 flex items-center gap-3">
        <h3 className="eyebrow text-sm">
          Imported routes <span className="text-muted-foreground font-normal">({routes.length})</span>
        </h3>
        <ShareMenu
          file={file}
          reference={reference}
          routes={routes}
          spans={spans}
          unit={unit}
          layerOffsetKm={layerOffsetKm}
          className="ml-auto"
        />
        <Popover>
          <PopoverTrigger
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -m-1 inline-flex rounded-full p-1 outline-none focus-visible:ring-2 max-sm:-m-3.5 max-sm:p-3.5"
            aria-label="What is mapped distance?"
          >
            <Info className="size-4" />
          </PopoverTrigger>
          <PopoverContent>
            <p>
              Mapped distance is how far along the reference route your imported route&apos;s effort would carry you,
              given the reference route&apos;s own terrain (Minetti cost-of-transport model). Efficiency is mapped
              distance divided by the imported route&apos;s actual distance.
            </p>
            <p className="mt-2">
              Drag a handle, or focus it and use the arrow keys, to reorder. The order sets where each import lands.
            </p>
          </PopoverContent>
        </Popover>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Import tools">
        <Button
          variant={cascadeOn ? "secondary" : "ghost"}
          size="icon-sm"
          aria-pressed={cascadeOn}
          onClick={onCascadeToggle}
          aria-label="Repeat the imports until they fill the route"
          title="Cascade: repeat until the route is full"
        >
          <Repeat className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onFindEfficiency("highest")}
          aria-label="Move the imports to where they are most efficient"
          title="Slide to highest efficiency"
        >
          <TrendingUp className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onFindEfficiency("lowest")}
          aria-label="Move the imports to where they are least efficient"
          title="Slide to lowest efficiency"
        >
          <TrendingDown className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={!canSplit}
          onClick={onSplitAtImports}
          aria-label="Split the reference route at the imports' boundaries"
          title="Split reference at imports"
        >
          <Scissors className="size-4" />
        </Button>
        <EqualEffortControl
          referenceName={reference.name}
          defaultActivityType={activityType}
          replacesImports
          onCreate={onCreateEqualEffort}
        />
      </div>
      {cascadeOn && cascadeSets > 0 && (
        <p className="font-display mb-2 text-sm" role="status">
          <span className="font-bold tabular-nums">≈ {cascadeSets.toFixed(cascadeSets < 10 ? 1 : 0)}×</span>{" "}
          <span className="text-muted-foreground font-sans">this set fills the route</span>
        </p>
      )}
      {notice && (
        <p className="text-muted-foreground mb-2 text-sm" role="status">
          {notice}
        </p>
      )}

      <ul className="border-border flex flex-col border-t" aria-label="Imported routes, in track order">
        {routes.map((route, i) => {
          const span = spanById.get(route.id);
          const rawKm = importedRouteTotalKm(route);
          const mappedKm = span ? span.endKm - span.startKm : 0;
          const dragging = draggingId === route.id;
          return (
            <li
              key={route.id}
              ref={(el) => {
                if (el) rowRefs.current.set(route.id, el);
                else rowRefs.current.delete(route.id);
              }}
              className={cn("border-border flex flex-col gap-1 border-b py-2.5 last:border-b-0", dragging && "bg-muted")}
            >
              {/* A fixed-height first line, so swapping the name for the rename field doesn't move anything. */}
              <div className="flex h-7 items-center gap-2">
                {routes.length > 1 && (
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) handleRefs.current.set(route.id, el);
                      else handleRefs.current.delete(route.id);
                    }}
                    aria-label={`Reorder ${route.name} — drag, or use the up and down arrow keys`}
                    title="Drag to reorder"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDraggingId(route.id);
                    }}
                    onPointerMove={onHandlePointerMove}
                    onPointerUp={() => setDraggingId(null)}
                    onPointerCancel={() => setDraggingId(null)}
                    onKeyDown={(e) => onHandleKeyDown(e, route.id)}
                    className={cn(
                      "text-muted-foreground hover:text-foreground focus-visible:ring-ring -mr-1 -ml-1 shrink-0 touch-none rounded p-0.5 outline-none focus-visible:ring-2",
                      dragging ? "cursor-grabbing" : "cursor-grab",
                    )}
                  >
                    <GripVertical className="size-[18px]" />
                  </button>
                )}
                <ClipBadge index={i} />
                {renaming === route.id ? (
                  <RenameField route={route} onRename={onRename} onDone={() => setRenaming(null)} />
                ) : (
                  <>
                    <span
                      className="min-w-0 flex-1 truncate font-semibold"
                      title={route.name}
                      onDoubleClick={() => setRenaming(route.id)}
                    >
                      {route.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setRenaming(route.id)}
                      aria-label={`Rename ${route.name}`}
                      title="Rename"
                      className="text-muted-foreground shrink-0"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onRemove(route.id)}
                      aria-label={`Remove ${route.name}`}
                      title="Remove"
                      className="text-muted-foreground hover:text-destructive shrink-0"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </>
                )}
                <span className="eyebrow border-border text-muted-foreground rounded-[3px] border px-1.5 text-2xs sm:hidden">
                  {route.activityType}
                </span>
                <EfficiencyBadge pct={efficiencyPct(mappedKm, rawKm)} />
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="font-display tabular-nums">
                  <span className="font-semibold">{formatDistance(rawKm, unit)}</span>
                  <span className="text-muted-foreground mx-1.5">→</span>
                  <span className="font-semibold">{formatDistance(mappedKm, unit)}</span>
                  <span className="text-muted-foreground ml-1.5 font-sans text-sm">on the route</span>
                </span>
                <span className="eyebrow border-border text-muted-foreground ml-auto rounded-[3px] border px-1.5 text-2xs max-sm:hidden">
                  {route.activityType}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="border-foreground flex items-center justify-between gap-3 border-t-2 pt-3">
        <span className="eyebrow text-muted-foreground text-xs">Total</span>
        <span className="flex items-center gap-2">
          <span className="font-display text-xl leading-none font-bold tabular-nums">{formatDistance(totalRawKm, unit)}</span>
          <span className="text-muted-foreground">→</span>
          <span className="font-display text-xl leading-none font-bold tabular-nums">{formatDistance(totalMappedKm, unit)}</span>
          <EfficiencyBadge pct={totalPct} />
        </span>
      </div>
      <p className="text-muted-foreground mt-3 text-sm max-sm:hidden">
        Mapped distance is how far each effort carries you along this route&apos;s own terrain. Efficiency is mapped
        distance divided by actual distance.
      </p>
    </section>
  );
}
