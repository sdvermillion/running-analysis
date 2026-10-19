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
        "rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
        pct >= 100 ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900",
      )}
    >
      {pct}%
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
    <section className={cn("flex flex-col gap-3 p-4", className)} aria-label="Imported route comparison">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-base font-semibold tracking-wide uppercase">
          Imported routes <span className="text-muted-foreground font-normal">({routes.length})</span>
        </h3>
        <Popover>
          <PopoverTrigger
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -m-1 inline-flex rounded-full p-1 outline-none focus-visible:ring-2"
            aria-label="What is mapped distance?"
          >
            <Info className="size-3.5" />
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

      <ul className="flex flex-col gap-2">
        {routes.map((route, i) => {
          const palette = CLIP_PALETTE[i % CLIP_PALETTE.length];
          const span = spanById.get(route.id);
          const rawKm = importedRouteTotalKm(route);
          const mappedKm = span ? span.endKm - span.startKm : 0;
          return (
            <li key={route.id} className="flex flex-col gap-0.5 text-sm">
              <div className="flex items-center gap-1.5">
                <span className={cn("size-2 shrink-0 rounded-full", palette.dot)} aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">{route.name}</span>
                <EfficiencyBadge pct={efficiencyPct(mappedKm, rawKm)} />
              </div>
              <div className="text-muted-foreground flex items-baseline gap-1.5 pl-3.5 text-xs">
                <span className="tabular-nums">{formatDistance(rawKm, unit)}</span>
                <span>→</span>
                <span className="tabular-nums">{formatDistance(mappedKm, unit)}</span>
                <span>on the route</span>
              </div>
            </li>
          );
        })}
      </ul>

      {routes.length > 1 && (
        <div className="mt-1 flex items-center justify-between gap-3 border-t pt-2 text-sm">
          <span className="text-muted-foreground">Total</span>
          <span className="flex items-baseline gap-1.5">
            <span className="font-semibold tabular-nums">{formatDistance(totalRawKm, unit)}</span>
            <span className="text-muted-foreground">→</span>
            <span className="font-semibold tabular-nums">{formatDistance(totalMappedKm, unit)}</span>
            <EfficiencyBadge pct={totalPct} />
          </span>
        </div>
      )}
    </section>
  );
}
