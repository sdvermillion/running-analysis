import InstagramIcon from "@/components/icons/InstagramIcon";

export const ADVENTURIZER_URL = "https://adventurizer.co";
export const ADVENTURIZER_INSTAGRAM_URL = "https://www.instagram.com/adventurizer.co/";

// The parent-brand mark, linking to adventurizer.co.
export function AdventurizerLogo({ className = "h-8" }: { className?: string }) {
  return (
    <a href={ADVENTURIZER_URL} target="_blank" rel="noreferrer noopener" className="inline-flex max-sm:p-2.5 max-sm:-m-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/img/adventurizer_logo.svg" alt="Adventurizer" className={`${className} block w-auto`} />
    </a>
  );
}

// Credit line with the brand's links. The workspace is full-viewport with no
// scroll, so this lives on the start screen and in the Help popover.
export default function BrandFooter({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`text-muted-foreground flex items-center gap-3 text-xs ${compact ? "flex-wrap" : "flex-col sm:flex-row"}`}>
      <AdventurizerLogo className={compact ? "h-6" : "h-8"} />
      <p>&copy; {new Date().getFullYear()} Adventurizer. All rights reserved.</p>
      {!compact && (
        <a href="/about" className="hover:text-primary underline underline-offset-4">
          About
        </a>
      )}
      <a
        href={ADVENTURIZER_INSTAGRAM_URL}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="Adventurizer on Instagram"
        className="hover:text-primary"
      >
        <InstagramIcon className="size-5" />
      </a>
    </div>
  );
}
