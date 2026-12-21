"use client";

import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CLIP_PALETTE } from "@/lib/clipPalette";
import { formatDistance, type Unit } from "@/lib/format";
import { importedRouteTotalKm, type ImportedRoute, type ImportedRouteSpan } from "@/lib/importedRoute";
import { cn } from "@/lib/utils";

export interface ImportedRouteComparisonPanelProps {
  routes: ImportedRoute[];
  spans: ImportedRouteSpan[];
  unit: Unit;
  className?: string;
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
  routes,
  spans,
  unit,
  className,
}: ImportedRouteComparisonPanelProps) {
  const spanById = new Map(spans.map((s) => [s.id, s]));
  const totalRawKm = routes.reduce((sum, r) => sum + importedRouteTotalKm(r), 0);
  const totalMappedKm = spans.length > 0 ? spans[spans.length - 1].endKm - spans[0].startKm : 0;
  const totalPct = efficiencyPct(totalMappedKm, totalRawKm);

  return (
    <section className={cn("flex flex-col pb-3", className)} aria-label="Imported route comparison">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="eyebrow text-sm">
          Imported routes <span className="text-muted-foreground font-normal">({routes.length})</span>
        </h3>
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
          </PopoverContent>
        </Popover>
      </div>

      <ul className="border-border flex flex-col border-t">
        {routes.map((route, i) => {
          const span = spanById.get(route.id);
          const rawKm = importedRouteTotalKm(route);
          const mappedKm = span ? span.endKm - span.startKm : 0;
          return (
            <li key={route.id} className="border-border flex flex-col gap-1 border-b py-2.5 last:border-b-0">
              <div className="flex items-center gap-2">
                <ClipBadge index={i} />
                <span className="min-w-0 flex-1 truncate font-semibold">{route.name}</span>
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
