"use client";

import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import DistanceInput from "@/components/DistanceInput";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import type { SegmentStats } from "@/lib/routeSegmentStats";
import { formatDistance, formatElevation, type Unit } from "@/lib/format";

const BLOG_POST_URL = "https://adventurizer.co/grade-expectations-predicting-performance-on-unseen-routes/";

export interface RouteSegmentStatsPanelProps {
  // The Share button, shown in the header.
  shareMenu?: React.ReactNode;
  stats: SegmentStats;
  activityType: "run" | "walk";
  onActivityTypeChange: (next: "run" | "walk") => void;
  unit: Unit;
  range: { startKm: number; endKm: number };
  totalKm: number;
  onRangeChange: (next: { startKm: number; endKm: number }) => void;
  className?: string;
}

// "7.5 km" -> ["7.5", "km"]; "+193 m" -> ["+193", "m"]; "0.9%" -> ["0.9%", ""]
function splitUnit(text: string): [string, string] {
  const i = text.lastIndexOf(" ");
  return i === -1 ? [text, ""] : [text.slice(0, i), text.slice(i + 1)];
}

function Stat({ label, value, info }: { label: string; value: string; info?: React.ReactNode }) {
  const [number, unit] = splitUnit(value);
  return (
    <div className="border-foreground border-t-2 py-3">
      <div className="eyebrow text-muted-foreground flex items-center gap-1 text-xs">
        {label}
        {info}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1.5">
        <span className="font-display text-display max-sm:text-[2rem] font-bold tabular-nums">{number}</span>
        {unit && <span className="text-muted-foreground text-sm">{unit}</span>}
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function signed(value: number, digits = 0): string {
  const rounded = value.toFixed(digits);
  return value > 0 ? `+${rounded}` : rounded;
}

// The selected section, answered as four big numbers — distance, climbing,
// grade and how far it feels on flat ground — with the rest (net change,
// loss, steepest) one click away. Exact start/end live here too.
export default function RouteSegmentStatsPanel({
  stats,
  activityType,
  onActivityTypeChange,
  unit,
  range,
  totalKm,
  onRangeChange,
  shareMenu,
  className,
}: RouteSegmentStatsPanelProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const clamp = (km: number) => Math.max(0, Math.min(totalKm, km));

  return (
    <section className={cn("flex flex-col", className)} aria-label="Selected section stats">
      <div className="flex items-start justify-between gap-3">
        <h3 className="eyebrow text-sm">Selected section</h3>
        {shareMenu && <span className="ml-auto">{shareMenu}</span>}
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
      <p className="font-display text-muted-foreground mt-0.5 mb-2 text-sm tabular-nums sm:hidden">
        {formatDistance(range.startKm, unit)} → {formatDistance(range.endKm, unit)}
      </p>
      <div className="font-display text-muted-foreground mt-1 mb-2.5 flex items-center gap-1.5 text-sm tabular-nums max-sm:hidden">
        <DistanceInput
          label={`Section start (${unit})`}
          valueKm={range.startKm}
          unit={unit}
          className="h-7 w-16 px-1.5 text-sm max-sm:w-20"
          onCommit={(km) => onRangeChange({ startKm: Math.min(clamp(km), range.endKm), endKm: range.endKm })}
        />
        <span aria-hidden>→</span>
        <DistanceInput
          label={`Section end (${unit})`}
          valueKm={range.endKm}
          unit={unit}
          className="h-7 w-16 px-1.5 text-sm max-sm:w-20"
          onCommit={(km) => onRangeChange({ startKm: range.startKm, endKm: Math.max(clamp(km), range.startKm) })}
        />
        <span>{unit}</span>
      </div>

      <div className="grid grid-cols-2 gap-x-6 sm:block">
      <Stat label="Distance" value={formatDistance(stats.rawDistanceKm, unit)} />
      <Stat label="Elevation gain" value={formatElevation(stats.totalGainM, unit, { signed: true })} />
      <Stat label="Average grade" value={`${signed(stats.avgGradePercent, 1)}%`} />
      <Stat
        label="Flat-equivalent effort"
        value={formatDistance(stats.effectiveFlatDistanceKm, unit)}
        info={
          <Popover>
            <PopoverTrigger
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -m-1 inline-flex rounded-full p-1 outline-none focus-visible:ring-2 max-sm:-m-3.5 max-sm:p-3.5"
              aria-label="What is flat-equivalent distance?"
            >
              <Info className="size-3.5" />
            </PopoverTrigger>
            <PopoverContent>
              <p className="font-sans text-sm tracking-normal normal-case">
                Flat-equivalent distance is how far you&apos;d go on flat ground for the same effort as this section —
                climbs cost more, gentle descents less (the Minetti cost-of-transport model for{" "}
                {activityType === "run" ? "running" : "walking"}).
              </p>
              <a
                href={BLOG_POST_URL}
                target="_blank"
                rel="noreferrer noopener"
                className="text-primary mt-2 inline-block font-sans text-sm font-medium tracking-normal normal-case underline-offset-2 hover:underline"
              >
                How it works
              </a>
            </PopoverContent>
          </Popover>
        }
      />
      </div>

      <button
        type="button"
        onClick={() => setMoreOpen((o) => !o)}
        aria-expanded={moreOpen}
        className="text-muted-foreground hover:text-foreground border-foreground flex min-h-11 items-center gap-1 border-t-2 text-xs font-medium sm:min-h-9"
      >
        {moreOpen ? "Fewer details" : "Elevation & grade details"}
        <ChevronDown className={cn("size-3.5 transition-transform", moreOpen && "rotate-180")} />
      </button>
      {moreOpen && (
        <dl className="pb-2">
          <DetailRow
            label="Start → end"
            value={`${formatElevation(stats.startElevationM, unit)} → ${formatElevation(stats.endElevationM, unit)}`}
          />
          <DetailRow label="Net change" value={formatElevation(stats.netElevationChangeM, unit, { signed: true })} />
          <DetailRow label="Total loss" value={formatElevation(-stats.totalLossM, unit)} />
          <DetailRow
            label="Steepest"
            value={`${signed(stats.maxGradePercent, 1)}%${stats.maxGradePercent >= 0 ? " ↑" : " ↓"}`}
          />
        </dl>
      )}
    </section>
  );
}
