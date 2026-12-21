import { AdventurizerLogo } from "@/components/BrandFooter";
import { cn } from "@/lib/utils";

// Top-left "RouteLab by [Adventurizer]" lockup. The logo is knocked out, so it
// takes the panel colour in both themes and needs no variant. On phones it
// drops to just the wordmark to leave room for the top-bar buttons.
export default function LockupPanel({ className }: { className?: string }) {
  return (
    <div className={cn("panel flex h-12 items-center gap-2.5 px-4 max-sm:h-11 max-sm:pr-3 max-[359px]:px-2", className)}>
      <span className="font-display text-[26px] leading-none font-bold tracking-[0.06em] uppercase max-sm:text-2xl max-[359px]:text-lg max-[359px]:tracking-[0.04em]">
        Route<span className="text-brand">Lab</span>
      </span>
      <span className="eyebrow text-muted-foreground text-2xs max-sm:hidden">by</span>
      <span className="flex items-center max-sm:hidden">
        <AdventurizerLogo className="h-8" />
      </span>
    </div>
  );
}
