"use client";

import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "light", label: "Light", icon: <Sun /> },
  { value: "dark", label: "Dark", icon: <Moon /> },
];

// Two-state Light | Dark control. Two toggle buttons (aria-pressed) rather than
// a radio group so each is its own tab stop and works with plain Enter/Space.
export default function ThemeSwitch({ className }: { className?: string }) {
  const theme = useTheme();
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <>
      {/* Phones: one button that shows the mode you would switch to. */}
      <button
        type="button"
        aria-label={`Switch to ${next} theme`}
        title={`Switch to ${next} theme`}
        onClick={() => setTheme(next)}
        className={cn(
          "panel text-foreground hover:bg-muted flex size-11 max-[359px]:size-10 items-center justify-center rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:hidden [&_svg]:size-4",
          className,
        )}
      >
        {next === "dark" ? <Moon /> : <Sun />}
      </button>
      <div
        role="group"
        aria-label="Colour theme"
        className={cn(
          "panel flex max-sm:hidden",
          className,
        )}
      >
        {OPTIONS.map((o) => {
          const pressed = theme === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={pressed}
              aria-label={`${o.label} theme`}
              title={`${o.label} theme`}
              onClick={() => setTheme(o.value)}
              className={cn(
                "flex size-11 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 [&_svg]:size-4",
                pressed
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground hover:bg-muted",
              )}
            >
              {o.icon}
            </button>
          );
        })}
      </div>
    </>
  );
}
