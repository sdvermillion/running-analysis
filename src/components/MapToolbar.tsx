"use client";

import { useRef, useState } from "react";
import * as MapLibreGL from "maplibre-gl";
import { CircleHelp, FolderOpen, Layers, Search } from "lucide-react";
import BrandFooter from "@/components/BrandFooter";
import ThemeSwitch from "@/components/ThemeSwitch";
import { Button } from "@/components/ui/button";
import { useMap } from "@/components/ui/map";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchPlaces, type PlaceResult } from "@/lib/geocode";
import { BASEMAPS, OVERLAYS, type OverlayId } from "@/lib/mapStyles";
import { SHORTCUTS } from "@/lib/shortcuts";
import { SLOPE_BUCKETS } from "@/lib/slopeSegments";
import type { MapViewSettings } from "@/lib/viewSettings";
import { cn } from "@/lib/utils";

export interface MapToolbarProps {
  view: MapViewSettings;
  onViewChange: (next: MapViewSettings) => void;
  // Slope colouring and distance labels need a route on the map.
  hasRoute: boolean;
  // Phones: the Files panel content, opened from a button in the top bar.
  filesPanel?: React.ReactNode;
}

// One search, two presentations: an inline field in the top bar on larger
// screens, an icon that opens the same field in a popover on phones.
function usePlaceSearch() {
  const { map } = useMap();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    abort.current?.abort();
    const ctl = (abort.current = new AbortController());
    setBusy(true);
    setError(null);
    try {
      setResults(await searchPlaces(q, ctl.signal));
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError("Search is unavailable right now.");
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const go = (p: PlaceResult) => {
    if (!map) return;
    if (p.bbox) {
      map.fitBounds(
        new MapLibreGL.LngLatBounds([p.bbox[0], p.bbox[1]], [p.bbox[2], p.bbox[3]]),
        { padding: 60, maxZoom: 15, duration: 800 },
      );
    } else {
      map.flyTo({ center: [p.lon, p.lat], zoom: 14, duration: 800 });
    }
    setResults(null);
  };

  return { query, setQuery, results, busy, error, submit, go };
}

type PlaceSearch = ReturnType<typeof usePlaceSearch>;

function SearchResults({ search, className }: { search: PlaceSearch; className?: string }) {
  const { results, error, go } = search;
  if (error) return <p className={cn("text-destructive text-xs", className)}>{error}</p>;
  if (!results) return null;
  if (results.length === 0) return <p className={cn("text-muted-foreground text-xs", className)}>No places found.</p>;
  return (
    <ul className={cn("flex flex-col gap-0.5", className)}>
      {results.map((p) => (
        <li key={`${p.lat},${p.lon},${p.name}`}>
          <button type="button" className="hover:bg-muted min-h-9 w-full rounded-md px-2 py-1 text-left text-sm" onClick={() => go(p)}>
            {p.name}
          </button>
        </li>
      ))}
    </ul>
  );
}

function SearchField({ search }: { search: PlaceSearch }) {
  return (
    <form onSubmit={search.submit} className="relative">
      <label className="panel flex h-11 w-[300px] items-center gap-2.5 px-4 max-sm:w-full">
        <Search className="text-muted-foreground size-4 shrink-0" aria-hidden />
        <input
          aria-label="Search for a place"
          placeholder="Search places"
          value={search.query}
          onChange={(e) => search.setQuery(e.target.value)}
          // 16px keeps iOS from zooming the page on focus.
          className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none sm:text-[15px]"
        />
        {search.busy && <span className="text-muted-foreground text-xs">…</span>}
      </label>
      {(search.results || search.error) && (
        <div className="panel absolute top-[calc(100%+0.5rem)] right-0 left-0 p-1.5 max-sm:static max-sm:mt-2 max-sm:border-0 max-sm:p-0 max-sm:shadow-none">
          <SearchResults search={search} />
        </div>
      )}
    </form>
  );
}

function Check({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 py-0.5 text-sm aria-disabled:opacity-50" aria-disabled={disabled}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function LayersPanel({ view, onViewChange, hasRoute }: MapToolbarProps) {
  const toggleOverlay = (id: OverlayId, on: boolean) =>
    onViewChange({ ...view, overlays: on ? [...view.overlays, id] : view.overlays.filter((o) => o !== id) });

  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-1 text-xs font-semibold">Basemap</legend>
        {BASEMAPS.map((b) => (
          <label key={b.id} className="flex items-center gap-2 py-0.5 text-sm">
            <input
              type="radio"
              name="basemap"
              checked={view.basemap === b.id}
              onChange={() => onViewChange({ ...view, basemap: b.id })}
            />
            {b.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-xs font-semibold">Overlays</legend>
        {OVERLAYS.map((o) => (
          <Check key={o.id} label={o.label} checked={view.overlays.includes(o.id)} onChange={(on) => toggleOverlay(o.id, on)} />
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-xs font-semibold">Route</legend>
        <Check label="Color by slope" checked={view.slope} disabled={!hasRoute} onChange={(slope) => onViewChange({ ...view, slope })} />
        <Check label="Distance markers" checked={view.kmMarkers} disabled={!hasRoute} onChange={(kmMarkers) => onViewChange({ ...view, kmMarkers })} />
        <Check label="3D terrain" checked={view.terrain} onChange={(terrain) => onViewChange({ ...view, terrain })} />
      </fieldset>
      {view.slope && hasRoute && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {SLOPE_BUCKETS.map((b) => (
            <li key={b.label} className="flex items-center gap-1 text-2xs">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: b.color }} />
              {b.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HelpPanel() {
  return (
    <>
      <h4 className="mb-2 text-sm font-semibold">Shortcuts</h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {SHORTCUTS.map((s) => (
          <div key={s.keys} className="contents">
            <dt className="font-medium whitespace-nowrap">{s.keys}</dt>
            <dd className="text-muted-foreground">{s.action}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 border-t pt-3">
        <BrandFooter compact />
      </div>
    </>
  );
}

const BAR_BUTTON = "panel size-11 rounded-lg p-0 max-[359px]:size-10!";

// The top-right bar: search, layers, help and the theme switch, all 44 px
// targets. On phones the search field collapses to an icon, and the Files
// panel gets a button here too (it can't sit open on a small screen).
export default function MapToolbar(props: MapToolbarProps) {
  const search = usePlaceSearch();
  const popovers = [
    { label: "Map layers", icon: <Layers />, content: <LayersPanel {...props} /> },
    { label: "Help", icon: <CircleHelp />, content: <HelpPanel /> },
  ];
  return (
    <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-10 flex items-start gap-2 max-sm:items-center max-sm:gap-1.5 sm:top-6 sm:right-6">
      <div className="max-sm:hidden">
        <SearchField search={search} />
      </div>
      <Popover>
        <PopoverTrigger
          render={<Button variant="outline" size="icon" className={cn(BAR_BUTTON, "sm:hidden")} />}
          aria-label="Search"
          title="Search"
        >
          <Search />
        </PopoverTrigger>
        <PopoverContent side="left" align="start" className="w-72">
          <SearchField search={search} />
        </PopoverContent>
      </Popover>
      {props.filesPanel && (
        <Popover>
          <PopoverTrigger
            render={<Button variant="outline" size="icon" className={cn(BAR_BUTTON, "sm:hidden")} />}
            aria-label="Files"
            title="Files"
          >
            <FolderOpen />
          </PopoverTrigger>
          <PopoverContent side="left" align="start" className="w-[min(20rem,calc(100vw-5rem))]">
            {props.filesPanel}
          </PopoverContent>
        </Popover>
      )}
      {popovers.map((item) => (
        <Popover key={item.label}>
          <PopoverTrigger
            render={<Button variant="outline" size="icon" className={cn(BAR_BUTTON, item.label === "Help" && "max-sm:hidden")} />}
            aria-label={item.label}
            title={item.label}
          >
            {item.icon}
          </PopoverTrigger>
          <PopoverContent side="bottom" align="end" className="w-72">
            {item.content}
          </PopoverContent>
        </Popover>
      ))}
      <ThemeSwitch />
    </div>
  );
}
