"use client";

import { useState } from "react";
import { ArrowLeft, Check, ChevronRight, FileSpreadsheet, ImageDown, Link2, Share2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buildComparison, comparisonCsv, comparisonFileName } from "@/lib/comparisonExport";
import { downloadBlob } from "@/lib/download";
import type { GpxFile } from "@/lib/doc/types";
import type { Unit } from "@/lib/format";
import type { ImportedRoute, ImportedRouteSpan } from "@/lib/importedRoute";
import type { ReferenceRoute } from "@/lib/referenceRoute";
import { createShare, listSharedLinks, shareUrl, stopSharing, type CreatedShare } from "@/lib/share/shareClient";
import type { SharedLink } from "@/lib/share/sharedLinks";
import { SHARE_TTL_DAYS, buildShareSnapshot } from "@/lib/share/snapshot";
import { cn } from "@/lib/utils";

const ITEM =
  "hover:bg-muted focus-visible:ring-ring/50 flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium outline-none focus-visible:ring-3 disabled:opacity-50 max-sm:min-h-11";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

// Shares the reference route and, when there are imports, the comparison:
// as a link anyone can open, an image card, or a CSV. The image and CSV are
// made in this browser; the link uploads the shared route (never the rest of
// the workspace) and expires.
export default function ShareMenu({
  file,
  reference,
  routes,
  spans,
  unit,
  layerOffsetKm,
  className,
}: {
  file: GpxFile;
  reference: ReferenceRoute;
  routes: ImportedRoute[];
  spans: ImportedRouteSpan[];
  unit: Unit;
  layerOffsetKm: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [includeImports, setIncludeImports] = useState(true);
  const [created, setCreated] = useState<CreatedShare | null>(null);
  const [copied, setCopied] = useState(false);
  // "links" lists what this browser has shared, so it can be copied or stopped later.
  const [view, setView] = useState<"menu" | "links">("menu");
  const [links, setLinks] = useState<SharedLink[]>(() => []);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const hasImports = routes.length > 0;

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const save = (kind: "image" | "csv") =>
    run(async () => {
      const comparison = buildComparison(reference, routes, spans);
      if (kind === "csv") {
        downloadBlob(
          new Blob([comparisonCsv(comparison, unit)], { type: "text/csv;charset=utf-8" }),
          comparisonFileName(comparison, "csv"),
        );
      } else {
        // The image code is only needed now, and only in the browser.
        const { renderComparisonPng } = await import("@/lib/comparisonImage");
        downloadBlob(await renderComparisonPng(comparison, reference, spans, unit), comparisonFileName(comparison, "png"));
      }
      setOpen(false);
    });

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const makeLink = () =>
    run(async () => {
      const link = await createShare(
        buildShareSnapshot(file, routes, layerOffsetKm, hasImports && includeImports),
      );
      setCreated(link);
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        try {
          await navigator.share({ title: file.name, url: link.url });
          setCopied(false);
          return;
        } catch {
          // Dismissed or unavailable: fall through to copying.
        }
      }
      await copy(link.url);
    });

  const stop = (id: string) =>
    run(async () => {
      await stopSharing(id);
      setLinks(listSharedLinks());
      if (created?.id === id) {
        setCreated(null);
        setCopied(false);
      }
    });

  const showLinks = () => {
    setError(null);
    setCopiedId(null);
    setLinks(listSharedLinks());
    setView("links");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setError(null);
          setCreated(null);
          setCopied(false);
          setView("menu");
          setLinks(listSharedLinks());
        }
      }}
    >
      <PopoverTrigger
        aria-label={hasImports ? "Share this comparison" : "Share this route"}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), className)}
      >
        <Share2 />
        Share
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" className="w-72 p-1.5">
        {view === "links" ? (
          <div className="flex flex-col gap-1 p-1.5">
            <button
              type="button"
              className={cn(ITEM, "text-muted-foreground")}
              onClick={() => {
                setView("menu");
                setError(null);
              }}
            >
              <ArrowLeft className="size-4 shrink-0" />
              Back
            </button>
            {links.length === 0 ? (
              <p className="text-muted-foreground px-2.5 py-2 text-sm">No links from this browser.</p>
            ) : (
              <ul aria-label="Links you have shared" className="flex flex-col">
                {links.map((l) => (
                  <li key={l.id} className="border-border flex flex-col gap-1.5 border-t px-2.5 py-2.5">
                    <span className="truncate text-sm font-semibold" title={l.name}>
                      {l.name}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Shared {dateFormat.format(new Date(l.createdAt))} · expires {dateFormat.format(new Date(l.expiresAt))}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(shareUrl(l.id));
                            setCopiedId(l.id);
                          } catch {
                            setCopiedId(null);
                          }
                        }}
                      >
                        {copiedId === l.id ? "Copied" : "Copy link"}
                      </button>
                      <button
                        type="button"
                        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-destructive flex-1")}
                        disabled={busy}
                        onClick={() => stop(l.id)}
                        aria-label={`Stop sharing ${l.name}`}
                      >
                        Stop sharing
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-muted-foreground px-2.5 pt-1 text-xs">
              Only links made in this browser are listed. Clearing its site data removes them from here, and they stay open until they expire.
            </p>
          </div>
        ) : created ? (
          <div className="flex flex-col gap-2 p-1.5">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Check className="size-4 shrink-0" />
              {copied ? "Link copied" : "Link ready"}
            </p>
            <input
              readOnly
              aria-label="Share link"
              value={created.url}
              onFocus={(e) => e.currentTarget.select()}
              className="border-input bg-card focus-visible:ring-ring/50 h-8 w-full rounded-md border px-2 text-base outline-none focus-visible:ring-3 sm:text-xs max-sm:h-11"
            />
            <div className="flex gap-2">
              <button
                type="button"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
                onClick={() => copy(created.url)}
              >
                Copy again
              </button>
              {links.some((l) => l.id === created.id) && (
                <button
                  type="button"
                  className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-destructive flex-1")}
                  disabled={busy}
                  onClick={() => stop(created.id)}
                >
                  Stop sharing
                </button>
              )}
            </div>
            <p className="text-muted-foreground text-xs">
              Anyone with the link can view it until {dateFormat.format(new Date(created.expiresAt))}, then it is deleted.
            </p>
          </div>
        ) : (
          <>
            <button type="button" className={ITEM} disabled={busy} onClick={makeLink}>
              <Link2 className="size-4 shrink-0" />
              <span className="flex flex-col">
                <span>{busy ? "Making link…" : "Copy link"}</span>
                <span className="text-muted-foreground text-xs font-normal">Opens in RouteLab, for {SHARE_TTL_DAYS} days</span>
              </span>
            </button>
            {hasImports && (
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 px-2.5 text-sm max-sm:min-h-11">
                <input
                  type="checkbox"
                  checked={includeImports}
                  onChange={(e) => setIncludeImports(e.target.checked)}
                  className="size-4 shrink-0"
                />
                Include imported routes
              </label>
            )}
            <p className="text-muted-foreground px-2.5 pt-0.5 pb-1.5 text-xs">
              This uploads {file.name}, with its waypoints, so anyone with the link can see where it goes
              {hasImports && includeImports ? ". Imported routes are shared as distance and elevation only" : ""}. Nothing else
              in your workspace is shared.
            </p>
            {links.length > 0 && (
              <button type="button" className={ITEM} onClick={showLinks}>
                <span className="flex-1">Links you&apos;ve shared ({links.length})</span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" />
              </button>
            )}
            {hasImports && (
              <>
                <div className="bg-border my-1 h-px" role="separator" />
                <button type="button" className={ITEM} disabled={busy} onClick={() => save("image")}>
                  <ImageDown className="size-4 shrink-0" />
                  <span className="flex flex-col">
                    <span>Save as image</span>
                    <span className="text-muted-foreground text-xs font-normal">A PNG card to share</span>
                  </span>
                </button>
                <button type="button" className={ITEM} disabled={busy} onClick={() => save("csv")}>
                  <FileSpreadsheet className="size-4 shrink-0" />
                  <span className="flex flex-col">
                    <span>Download CSV</span>
                    <span className="text-muted-foreground text-xs font-normal">For a spreadsheet</span>
                  </span>
                </button>
              </>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive px-2.5 py-1.5 text-xs">
            {error}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
