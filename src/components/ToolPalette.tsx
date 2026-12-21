"use client";

import { MapPin, MousePointer2, PenLine, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Tool } from "@/components/EditLayer";
import type { GpxFile } from "@/lib/doc/types";
import type { WorkspaceAction } from "@/lib/doc/workspace";
import { ROUTING_PROFILES, type RoutingProfile } from "@/lib/routing/routing";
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
  dispatch: React.Dispatch<WorkspaceAction>;
}

const HINTS: Record<Tool, string> = {
  select: "Drag a point to move it, click the line to add a point, right-click a point to delete it.",
  draw: "Click the map to extend the route. Esc to stop.",
  new: "Click the map to place the start, then click again for the next point.",
  waypoint: "Click the map to drop a waypoint.",
};

export default function ToolPalette({
  tool,
  onToolChange,
  profile,
  onProfileChange,
  file,
  selectedWaypoint,
  onSelectWaypoint,
  status,
  dispatch,
}: ToolPaletteProps) {
  const editable = !!file && file.segments.length === 1;
  const waypoint = file && selectedWaypoint !== null ? file.waypoints[selectedWaypoint] : undefined;

  const tools: { value: Tool; label: string; icon: React.ReactNode; disabled?: boolean; title?: string }[] = [
    { value: "select", label: "Select", icon: <MousePointer2 /> },
    {
      value: "draw",
      label: "Extend",
      icon: <PenLine />,
      disabled: !editable,
      title: editable ? undefined : "Needs an open file with a single segment",
    },
    { value: "new", label: "New route", icon: <Plus /> },
    { value: "waypoint", label: "Waypoint", icon: <MapPin />, disabled: !file },
  ];

  return (
    <div className="pointer-events-none absolute top-3 right-14 left-3 z-10 flex justify-center sm:left-72">
      <div className="bg-card/95 text-card-foreground pointer-events-auto flex max-w-full flex-col gap-1.5 rounded-xl border p-1.5 shadow-md backdrop-blur">
        <div className="flex flex-wrap items-center gap-1">
          {tools.map((t) => (
            <Button
              key={t.value}
              size="sm"
              variant={tool === t.value ? "default" : "ghost"}
              disabled={t.disabled}
              title={t.title}
              aria-pressed={tool === t.value}
              onClick={() => onToolChange(t.value)}
            >
              {t.icon}
              <span className={cn("hidden sm:inline")}>{t.label}</span>
              <span className="sr-only sm:hidden">{t.label}</span>
            </Button>
          ))}
          <select
            aria-label="Routing profile"
            value={profile}
            onChange={(e) => onProfileChange(e.target.value as RoutingProfile)}
            className="bg-background h-7 rounded-lg border px-1.5 text-base sm:text-[0.8rem]"
          >
            {ROUTING_PROFILES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {waypoint && file && selectedWaypoint !== null ? (
          <div className="flex items-center gap-1">
            <Input
              aria-label="Waypoint name"
              placeholder="Name"
              value={waypoint.name}
              onChange={(e) =>
                dispatch({ type: "updateWaypoint", id: file.id, index: selectedWaypoint, patch: { name: e.target.value } })
              }
              className="h-7 min-w-0 flex-1 text-base sm:text-sm"
            />
            <Input
              aria-label="Waypoint description"
              placeholder="Description"
              value={waypoint.desc ?? ""}
              onChange={(e) =>
                dispatch({ type: "updateWaypoint", id: file.id, index: selectedWaypoint, patch: { desc: e.target.value } })
              }
              className="hidden h-7 min-w-0 flex-1 text-base sm:block sm:text-sm"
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
        ) : (
          <p className="text-muted-foreground px-1 text-xs">{HINTS[tool]}</p>
        )}
        {status && <p className="text-destructive px-1 text-xs">{status}</p>}
      </div>
    </div>
  );
}
