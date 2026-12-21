"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { fromUnit, toUnit, type Unit } from "@/lib/format";
import { cn } from "@/lib/utils";

// A distance field (shown in the chosen unit, committed back as km) that
// edits a draft and only commits on blur/Enter, so typing "1" on the way to
// "120" doesn't yank the selection around.
export default function DistanceInput({
  label,
  valueKm,
  unit,
  onCommit,
  className,
}: {
  label: string;
  valueKm: number;
  unit: Unit;
  onCommit: (km: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const value = Number.parseFloat(draft);
    if (Number.isFinite(value)) onCommit(fromUnit(value, unit));
    setDraft(null);
  };

  return (
    <Input
      aria-label={label}
      type="number"
      inputMode="decimal"
      step="0.1"
      value={draft ?? toUnit(valueKm, unit).toFixed(1)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      // text-base below sm: 16px keeps iOS from zooming the page on focus.
      className={cn("h-8 w-20 text-base tabular-nums sm:text-sm", className)}
    />
  );
}
