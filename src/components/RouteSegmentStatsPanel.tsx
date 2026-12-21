"use client";

import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import type { SegmentStats } from "@/lib/routeSegmentStats";
import { formatDistance, formatElevation, type Unit } from "@/lib/format";

const BLOG_POST_URL = "https://adventurizer.co/grade-expectations-predicting-performance-on-unseen-routes/";

export interface RouteSegmentStatsPanelProps {
  stats: SegmentStats;
  activityType: "run" | "walk";
  onActivityTypeChange: (next: "run" | "walk") => void;
  unit: Unit;
  className?: string;
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function StatGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <h4 className="text-muted-foreground mb-1 text-[11px] font-semibold tracking-wide uppercase">{title}</h4>
      <dl>{children}</dl>
    </div>
  );
}

function signed(value: number, digits = 0): string {
  const rounded = value.toFixed(digits);
  return value > 0 ? `+${rounded}` : rounded;
}

// Leads with the answer the tool exists for — how hard the selected section
// is compared to flat ground — then the supporting elevation/grade detail.
// On phones the detail collapses behind a toggle so the chart keeps room.
export default function RouteSegmentStatsPanel({
  stats,
  activityType,
  onActivityTypeChange,
  unit,
  className,
}: RouteSegmentStatsPanelProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const effortPct =
    stats.rawDistanceKm > 0 ? Math.round((stats.effectiveFlatDistanceKm / stats.rawDistanceKm - 1) * 100) : 0;

  return (
    <section className={cn("flex flex-col gap-3 p-4", className)} aria-label="Selected section stats">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-base font-semibold tracking-wide uppercase">Selected section</h3>
        <SegmentedControl
          aria-label="Pace model"
          value={activityType}
          onValueChange={onActivityTypeChange}
          options={[
            { value: "walk", label: "Walk" },
            { value: "run", label: "Run" },
          ]}
        />
      </div>

      <div className="flex flex-col gap-0.5">
        <p className="flex items-baseline gap-1.5">
          <span className="font-display text-3xl font-semibold tracking-tight tabular-nums">
            {formatDistance(stats.rawDistanceKm, unit)}
          </span>
          <span className="text-muted-foreground text-sm">on the route</span>
        </p>
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
          <span>
            feels like{" "}
            <span className="font-semibold tabular-nums">{formatDistance(stats.effectiveFlatDistanceKm, unit)}</span>{" "}
            flat
          </span>
          {stats.rawDistanceKm > 0 && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                effortPct > 0 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900",
              )}
            >
              {effortPct > 0 ? "+" : ""}
              {effortPct}%
            </span>
          )}
          <Popover>
            <PopoverTrigger
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -m-1 inline-flex rounded-full p-1 outline-none focus-visible:ring-2"
              aria-label="What is flat-equivalent distance?"
            >
              <Info className="size-3.5" />
            </PopoverTrigger>
            <PopoverContent>
              <p>
                Flat-equivalent distance is how far you&apos;d go on flat ground for the same effort as this section —
                climbs cost more, gentle descents less (the Minetti cost-of-transport model for{" "}
                {activityType === "run" ? "running" : "walking"}).
              </p>
              <a
                href={BLOG_POST_URL}
                target="_blank"
                rel="noreferrer noopener"
                className="text-primary mt-2 inline-block font-medium underline-offset-2 hover:underline"
              >
                How it works
              </a>
            </PopoverContent>
          </Popover>
        </p>
      </div>

      <button
        type="button"
        onClick={() => setDetailsOpen((o) => !o)}
        aria-expanded={detailsOpen}
        className="text-muted-foreground hover:text-foreground flex items-center gap-1 self-start text-xs font-medium sm:hidden"
      >
        {detailsOpen ? "Hide details" : "Elevation & grade details"}
        <ChevronDown className={cn("size-3.5 transition-transform", detailsOpen && "rotate-180")} />
      </button>

      <div className={cn("flex-col gap-3 sm:flex", detailsOpen ? "flex" : "hidden")}>
        <StatGroup title="Elevation">
          <StatRow
            label="Start → end"
            value={`${formatElevation(stats.startElevationM, unit)} → ${formatElevation(stats.endElevationM, unit)}`}
          />
          <StatRow label="Net change" value={formatElevation(stats.netElevationChangeM, unit, { signed: true })} />
          <StatRow label="Total gain" value={formatElevation(stats.totalGainM, unit, { signed: true })} />
          <StatRow label="Total loss" value={formatElevation(-stats.totalLossM, unit)} />
        </StatGroup>
        <StatGroup title="Grade">
          <StatRow label="Average" value={`${signed(stats.avgGradePercent, 1)}%`} />
          <StatRow
            label="Steepest"
            value={`${signed(stats.maxGradePercent, 1)}%${stats.maxGradePercent >= 0 ? " ↑" : " ↓"}`}
          />
        </StatGroup>
      </div>
    </section>
  );
}
