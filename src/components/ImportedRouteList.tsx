"use client";

import { useRef, useState } from "react";
import { GripVertical, Pencil, Trash2 } from "lucide-react";
import { ClipBadge } from "@/components/ImportedRouteComparisonPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDistance, type Unit } from "@/lib/format";
import { importedRouteTotalKm, moveImportedRoute, moveImportedRouteTo, type ImportedRoute } from "@/lib/importedRoute";
import { cn } from "@/lib/utils";

export interface ImportedRouteListProps {
  routes: ImportedRoute[];
  unit: Unit;
  onRemove: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onReorder: (next: ImportedRoute[]) => void;
}

function RenameField({
  route,
  onRename,
  onDone,
}: {
  route: ImportedRoute;
  onRename: (id: string, name: string) => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(route.name);
  // Escape unmounts the field, which can still fire blur: don't save then.
  const cancelled = useRef(false);
  const commit = () => {
    if (!cancelled.current) onRename(route.id, draft);
    onDone();
  };
  return (
    <Input
      autoFocus
      aria-label="Imported route name"
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") {
          cancelled.current = true;
          onDone();
        }
      }}
      className="h-7 min-w-0 flex-1 text-base sm:text-sm"
    />
  );
}

// The imported routes in sequence order (top = first clip on the track), each
// with a handle to drag it into place, a pencil to rename it and a trash
// button. Drag needs no library: while a handle is held, whichever row the
// pointer is over is the target index. Arrow keys on a focused handle move it
// one step, for keyboard and screen-reader users.
export default function ImportedRouteList({ routes, unit, onRemove, onRename, onReorder }: ImportedRouteListProps) {
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const handleRefs = useRef(new Map<string, HTMLButtonElement>());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const indexUnderPointer = (clientY: number): number => {
    const rects = routes.map((r) => rowRefs.current.get(r.id)?.getBoundingClientRect());
    const first = rects[0];
    const last = rects[rects.length - 1];
    // Past either end of the list, the pointer still means "first"/"last".
    if (first && clientY < first.top) return 0;
    if (last && clientY > last.bottom) return routes.length - 1;
    return rects.findIndex((rect) => rect && clientY >= rect.top && clientY <= rect.bottom);
  };

  const onHandlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, id: string) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(id);
  };
  const onHandlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingId) return;
    const target = indexUnderPointer(e.clientY);
    if (target !== -1) onReorder(moveImportedRouteTo(routes, draggingId, target));
  };
  const endDrag = () => setDraggingId(null);

  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    const direction = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (direction === 0) return;
    e.preventDefault();
    onReorder(moveImportedRoute(routes, id, direction));
    // Re-ordering moves the row's DOM node, which can drop focus with it.
    requestAnimationFrame(() => handleRefs.current.get(id)?.focus());
  };

  return (
    <ul className="flex flex-col gap-0.5" aria-label="Imported routes, in track order">
      {routes.map((route, i) => {
        const dragging = draggingId === route.id;
        return (
          <li
            key={route.id}
            ref={(el) => {
              if (el) rowRefs.current.set(route.id, el);
              else rowRefs.current.delete(route.id);
            }}
            className={cn("rounded-md py-1 pr-0.5 text-sm", dragging && "bg-muted ring-border ring-1")}
          >
            {/* A fixed-height first line, so swapping the name for the rename field doesn't move anything. */}
            <div className="flex h-7 items-center gap-2">
              {routes.length > 1 && (
                <button
                  type="button"
                  ref={(el) => {
                    if (el) handleRefs.current.set(route.id, el);
                    else handleRefs.current.delete(route.id);
                  }}
                  aria-label={`Reorder ${route.name} — drag, or use the up and down arrow keys`}
                  title="Drag to reorder"
                  onPointerDown={(e) => onHandlePointerDown(e, route.id)}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onKeyDown={(e) => onHandleKeyDown(e, route.id)}
                  className={cn(
                    "text-muted-foreground hover:text-foreground focus-visible:ring-ring -ml-0.5 shrink-0 touch-none rounded p-0.5 outline-none focus-visible:ring-2",
                    dragging ? "cursor-grabbing" : "cursor-grab",
                  )}
                >
                  <GripVertical className="size-[18px]" />
                </button>
              )}
              <ClipBadge index={i} />
              {renaming === route.id ? (
                <RenameField route={route} onRename={onRename} onDone={() => setRenaming(null)} />
              ) : (
                <>
                  <span
                    className="min-w-0 flex-1 truncate text-[15px] font-semibold"
                    title={route.name}
                    onDoubleClick={() => setRenaming(route.id)}
                  >
                    {route.name}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setRenaming(route.id)}
                    aria-label={`Rename ${route.name}`}
                    title="Rename"
                    className="text-muted-foreground shrink-0"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onRemove(route.id)}
                    aria-label={`Remove ${route.name}`}
                    title="Remove"
                    className="text-muted-foreground hover:text-destructive shrink-0"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </>
              )}
            </div>
            <div
              className={cn(
                "text-muted-foreground flex items-baseline gap-2 pb-0.5",
                // Lines up under the name: handle (22px) + badge (18px) + gaps.
                routes.length > 1 ? "pl-[3.25rem]" : "pl-[1.75rem]",
              )}
            >
              <span className="font-display text-foreground text-[15px] font-semibold tabular-nums">
                {formatDistance(importedRouteTotalKm(route), unit)}
              </span>
              <span className="eyebrow border-border shrink-0 rounded-[3px] border px-1.5 text-2xs">
                {route.activityType}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
