"use client";

import { MapPin, MousePointer2, PenLine, Plus, Redo2, Route, Scissors, Trash2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { Tool } from "@/components/EditLayer";
import type { GpxFile } from "@/lib/doc/types";
import type { WorkspaceAction } from "@/lib/doc/workspace";
import { ROUTING_PROFILES, type RoutingProfile } from "@/lib/routing/routing";
import { WAYPOINT_TYPES, waypointType } from "@/lib/waypointTypes";
import { cn } from "@/lib/utils";

export interface ToolPaletteProps {
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  profile: RoutingProfile;
  onProfileChange: (profile: RoutingProfile) => void;
  // The active file, if any (null before the first route exists).
  file: GpxFile | null;
  selectedWaypoint: number | null;
  onSelectWaypoint: (index: number | null) => void;
  status: string | null;
  onDismissStatus: () => void;
  dispatch: React.Dispatch<WorkspaceAction>;
  canUndo?: boolean;
  canRedo?: boolean;
}

const HINTS: Record<Tool, string> = {
  select: "Drag a point to move it, click the line to add a point, right-click a point to delete it.",
  draw: "Click the map to extend the route. Esc to stop.",
  new: "Click the map to place the start, then click again for the next point.",
  waypoint: "Click the map to drop a waypoint.",
  split: "Click the route where you want to cut it in two. Esc to cancel.",
};

const STRIP_BUTTON =
  "flex size-11 shrink-0 items-center justify-center rounded-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-[18px]";

// The vertical tool strip down the left edge: Select, Extend, New route and
// Waypoint, then the routing profile and undo/redo. Hints, waypoint editing
// and routing errors float beside the Files panel.
export default function ToolPalette({
  tool,
  onToolChange,
  profile,
  onProfileChange,
  file,
  selectedWaypoint,
  onSelectWaypoint,
  status,
  onDismissStatus,
  dispatch,
  canUndo,
  canRedo,
}: ToolPaletteProps) {
  const editable = !!file && file.segments.length === 1;
  const waypoint = file && selectedWaypoint !== null ? file.waypoints[selectedWaypoint] : undefined;

  const tools: { value: Tool; label: string; key: string; icon: React.ReactNode; disabled?: boolean; title?: string }[] = [
    { value: "select", label: "Select", key: "S", icon: <MousePointer2 /> },
    {
      value: "draw",
      label: "Extend route",
      key: "E",
      icon: <PenLine />,
      disabled: !editable,
      title: editable ? undefined : "Needs an open file with a single segment",
    },
    { value: "new", label: "New route", key: "N", icon: <Plus /> },
    { value: "waypoint", label: "Waypoint", key: "W", icon: <MapPin />, disabled: !file },
    { value: "split", label: "Split route", key: "C", icon: <Scissors />, disabled: !file },
  ];

  const floatingCard =
    "panel animate-in fade-in-0 absolute z-10 p-2 max-sm:fixed max-sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+7rem)] max-sm:right-16 max-sm:left-[4.5rem] sm:top-24 sm:left-[408px] sm:max-w-[360px]";

  return (
    <>
      <div className="panel animate-in fade-in-0 slide-in-from-left-2 absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] left-[max(0.75rem,env(safe-area-inset-left))] z-10 flex flex-col gap-1 p-1.5 sm:top-24 sm:left-6">
        {tools.map((t) => (
          <button
            key={t.value}
            type="button"
            title={t.title ?? `${t.label} (${t.key})`}
            aria-label={`${t.label} (${t.key})`}
            aria-pressed={tool === t.value}
            disabled={t.disabled}
            onClick={() => onToolChange(t.value)}
            className={cn(
              STRIP_BUTTON,
              tool === t.value ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
            )}
          >
            {t.icon}
          </button>
        ))}
        <div className="bg-border my-0.5 h-px" aria-hidden />
        {/* The native picker sits invisibly over the icon: one control on
            every screen size, and the OS picker on phones. */}
        <div className="text-foreground hover:bg-muted relative flex size-11 shrink-0 items-center justify-center rounded-sm">
          <Route className="pointer-events-none size-[18px]" aria-hidden />
          <select
            aria-label="Routing profile"
            title={`Routing profile: ${ROUTING_PROFILES.find((p) => p.value === profile)?.label ?? ""}`}
            value={profile}
            onChange={(e) => onProfileChange(e.target.value as RoutingProfile)}
            className="focus-visible:ring-ring/50 absolute inset-0 size-full cursor-pointer rounded-sm text-base opacity-0 focus-visible:opacity-100 focus-visible:ring-3"
          >
            {ROUTING_PROFILES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {canUndo !== undefined && (
          <>
            <div className="bg-border my-0.5 h-px max-sm:hidden" aria-hidden />
            <button
              type="button"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              disabled={!canUndo}
              onClick={() => dispatch({ type: "undo" })}
              className={cn(STRIP_BUTTON, "text-foreground hover:bg-muted max-sm:hidden")}
            >
              <Undo2 />
            </button>
            <button
              type="button"
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              disabled={!canRedo}
              onClick={() => dispatch({ type: "redo" })}
              className={cn(STRIP_BUTTON, "text-foreground hover:bg-muted max-sm:hidden")}
            >
              <Redo2 />
            </button>
          </>
        )}
      </div>

      {waypoint && file && selectedWaypoint !== null ? (
        <div role="group" aria-label="Edit waypoint" className={cn(floatingCard, "flex flex-col gap-1.5")}>
          <div className="flex items-center gap-1">
            <Input
              aria-label="Waypoint name"
              placeholder="Name"
              value={waypoint.name}
              onChange={(e) =>
                dispatch({ type: "updateWaypoint", id: file.id, index: selectedWaypoint, patch: { name: e.target.value } })
              }
              className="h-8 min-w-0 flex-1 text-base sm:text-sm"
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Delete waypoint"
              onClick={() => {
                dispatch({ type: "removeWaypoint", id: file.id, index: selectedWaypoint });
                onSelectWaypoint(null);
              }}
            >
              <Trash2 />
            </Button>
          </div>
          <Select
            aria-label="Waypoint type"
            value={waypointType(waypoint)?.sym ?? waypoint.sym ?? ""}
            onChange={(e) =>
              dispatch({
                type: "updateWaypoint",
                id: file.id,
                index: selectedWaypoint,
                patch: { sym: e.target.value || undefined },
              })
            }
            className="h-8 text-base sm:text-sm"
          >
            <option value="">Waypoint</option>
            {WAYPOINT_TYPES.map((t) => (
              <option key={t.id} value={t.sym}>
                {t.label}
              </option>
            ))}
            {/* A symbol from an imported file that isn't one of ours: keep it. */}
            {waypoint.sym && !waypointType(waypoint) && <option value={waypoint.sym}>{waypoint.sym}</option>}
          </Select>
          <Input
            aria-label="Waypoint description"
            placeholder="Description"
            value={waypoint.desc ?? ""}
            onChange={(e) =>
              dispatch({ type: "updateWaypoint", id: file.id, index: selectedWaypoint, patch: { desc: e.target.value } })
            }
            className="h-8 min-w-0 text-base sm:text-sm"
          />
        </div>
      ) : (
        <p
          className={cn(
            floatingCard,
            "text-muted-foreground px-3 py-1.5 text-xs max-lg:hidden max-sm:sr-only lg:max-w-[min(360px,calc(100vw-47.5rem))]",
          )}
        >
          {HINTS[tool]}
        </p>
      )}
      {status && (
        <div
          role="status"
          className={cn(floatingCard, "top-[9.5rem] flex items-center gap-1 py-1.5 pr-1.5 pl-3 sm:top-36")}
        >
          <p className="text-destructive min-w-0 flex-1 text-xs">{status}</p>
          <Button variant="ghost" size="icon-xs" aria-label="Dismiss message" onClick={onDismissStatus}>
            <X />
          </Button>
        </div>
      )}
    </>
  );
}
