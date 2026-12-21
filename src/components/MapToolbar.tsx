"use client";

import { useRef, useState } from "react";
import * as MapLibreGL from "maplibre-gl";
import { CircleHelp, Layers, Search } from "lucide-react";
import BrandFooter from "@/components/BrandFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMap } from "@/components/ui/map";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchPlaces, type PlaceResult } from "@/lib/geocode";
import { BASEMAPS, OVERLAYS, type OverlayId } from "@/lib/mapStyles";
import { SHORTCUTS } from "@/lib/shortcuts";
import { SLOPE_BUCKETS } from "@/lib/slopeSegments";
import type { MapViewSettings } from "@/lib/viewSettings";

export interface MapToolbarProps {
  view: MapViewSettings;
  onViewChange: (next: MapViewSettings) => void;
  // Slope colouring and distance labels need a route on the map.
  hasRoute: boolean;
}

function SearchPanel() {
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
  };

  return (
    <>
      <form onSubmit={submit} className="flex gap-1.5">
        <Input
          aria-label="Search for a place"
          placeholder="Search a place"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 min-w-0 flex-1 text-base sm:text-sm"
        />
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "…" : "Go"}
        </Button>
      </form>
      {error && <p className="text-destructive mt-2 text-xs">{error}</p>}
      {results && results.length === 0 && !error && <p className="text-muted-foreground mt-2 text-xs">No places found.</p>}
      {results && results.length > 0 && (
        <ul className="mt-2 flex flex-col gap-0.5">
          {results.map((p) => (
            <li key={`${p.lat},${p.lon},${p.name}`}>
              <button
                type="button"
                className="hover:bg-muted w-full rounded-md px-2 py-1 text-left text-xs"
                onClick={() => go(p)}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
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
            <li key={b.label} className="flex items-center gap-1 text-[11px]">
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

// Icon buttons down the map's top-right edge, each opening a popover to its left.
export default function MapToolbar(props: MapToolbarProps) {
  const items = [
    { label: "Search", icon: <Search />, content: <SearchPanel /> },
    { label: "Map layers", icon: <Layers />, content: <LayersPanel {...props} /> },
    { label: "Help", icon: <CircleHelp />, content: <HelpPanel /> },
  ];
  return (
    <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
      {items.map((item) => (
        <Popover key={item.label}>
          <PopoverTrigger
            render={<Button variant="outline" size="icon" className="bg-card/95 shadow-md backdrop-blur" />}
            aria-label={item.label}
            title={item.label}
          >
            {item.icon}
          </PopoverTrigger>
          <PopoverContent side="left" align="start" className="w-72">
            {item.content}
          </PopoverContent>
        </Popover>
      ))}
    </div>
  );
}
