"use client";

import { useState } from "react";
import { Equal } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

export interface EqualEffortControlProps {
  referenceName?: string;
  defaultActivityType: "run" | "walk";
  // Whether creating them will replace routes the user already imported.
  replacesImports: boolean;
  onCreate: (count: number, activityType: "run" | "walk") => void;
  // Visual style: an icon in the tools row, or a full-width button.
  variant?: "icon" | "button";
}

const MIN_N = 2;
const MAX_N = 50;

// Divides the reference route into N parts of equal effort (equal flat-ground
// equivalent distance), as flat pseudo-imports — the reference itself is not cut.
export default function EqualEffortControl({
  referenceName,
  defaultActivityType,
  replacesImports,
  onCreate,
  variant = "icon",
}: EqualEffortControlProps) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState("4");
  const [activityType, setActivityType] = useState(defaultActivityType);
  const n = Math.round(Number(count));
  const valid = Number.isFinite(n) && n >= MIN_N && n <= MAX_N;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setActivityType(defaultActivityType);
      }}
    >
      <PopoverTrigger
        aria-label="Divide the route into equal-effort parts"
        title="Equal-effort parts"
        className={cn(
          variant === "icon"
            ? buttonVariants({ variant: "ghost", size: "icon-sm" })
            : buttonVariants({ variant: "outline", size: "lg" }) + " h-11 w-full text-[15px] font-semibold",
        )}
      >
        <Equal className="size-4" />
        {variant === "button" && "Equal-effort parts"}
      </PopoverTrigger>
      <PopoverContent side={variant === "icon" ? "bottom" : "right"} align="start" className="w-72 p-4">
        <h4 className="eyebrow text-sm">Equal-effort parts</h4>
        <p className="text-muted-foreground mt-1 text-sm">
          Adds flat routes that each take the same effort, together covering {referenceName ?? "the reference route"}.
          The reference itself is not cut — use “Split at imports” afterwards for that.
        </p>
        <label className="eyebrow text-muted-foreground mt-3 mb-1.5 block text-xs" htmlFor="equal-effort-n">
          Parts ({MIN_N}–{MAX_N})
        </label>
        <Input
          id="equal-effort-n"
          type="number"
          inputMode="numeric"
          min={MIN_N}
          max={MAX_N}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          className="h-9 text-base sm:text-sm"
        />
        <h5 className="eyebrow text-muted-foreground mt-3 mb-1.5 text-xs">Effort model</h5>
        <SegmentedControl
          aria-label="Activity type"
          fill
          size="default"
          value={activityType}
          onValueChange={setActivityType}
          options={[
            { value: "run", label: "Run" },
            { value: "walk", label: "Walk" },
          ]}
        />
        {replacesImports && (
          <p className="text-warning-foreground mt-2 text-sm">This replaces your current imported routes.</p>
        )}
        <Button
          size="lg"
          className="mt-3 h-11 w-full text-[15px] font-semibold"
          disabled={!valid}
          onClick={() => {
            onCreate(n, activityType);
            setOpen(false);
          }}
        >
          Create {valid ? n : ""} parts
        </Button>
      </PopoverContent>
    </Popover>
  );
}
