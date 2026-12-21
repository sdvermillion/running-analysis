"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

// A small radio-group styled as joined pill buttons — for picking one of 2–4
// mutually exclusive, *named* options (km/mi, Walk/Run), where a Switch would
// leave it ambiguous which label "on" means. Arrow keys move the selection,
// per the WAI-ARIA radio group pattern.
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  name,
  disabled,
  size = "sm",
  fill,
  className,
  "aria-label": ariaLabel,
}: {
  value: T;
  onValueChange: (next: T) => void;
  options: SegmentedOption<T>[];
  // When set, a hidden input carries the value so the control works inside a
  // plain <form action>.
  name?: string;
  disabled?: boolean;
  size?: "sm" | "default";
  // Stretch to the container, options sharing the width equally.
  fill?: boolean;
  className?: string;
  "aria-label": string;
}) {
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    onValueChange(options[next].value);
    buttonsRef.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={cn(
        "bg-muted inline-flex shrink-0 items-center rounded-lg p-0.5",
        fill && "flex w-full",
        disabled && "opacity-50",
        className,
      )}
    >
      {name && <input type="hidden" name={name} value={value} />}
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonsRef.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              fill && "flex-1",
              "rounded-md font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
              size === "sm" ? "h-7 px-2.5 text-xs max-sm:h-11 max-sm:min-w-11" : "h-8 px-3 text-sm max-sm:h-11 max-sm:min-w-11",
              selected
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
