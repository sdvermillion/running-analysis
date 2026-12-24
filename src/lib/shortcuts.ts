import type { Tool } from "@/components/EditLayer";

// Single-key tool shortcuts (ignored while typing in a field).
export const TOOL_KEYS: Record<string, Tool> = {
  s: "select",
  e: "draw",
  n: "new",
  w: "waypoint",
  c: "split",
};

export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "S", action: "Select tool" },
  { keys: "E", action: "Extend the active route" },
  { keys: "N", action: "Start a new route" },
  { keys: "W", action: "Waypoint tool" },
  { keys: "C", action: "Split tool (cut the route where you click)" },
  { keys: "Esc", action: "Back to Select" },
  { keys: "Ctrl/Cmd + Z", action: "Undo" },
  { keys: "Ctrl/Cmd + Shift + Z", action: "Redo" },
  { keys: "Right-click a point", action: "Delete an anchor or waypoint" },
  { keys: "Ctrl/Cmd + wheel (chart)", action: "Zoom the elevation chart" },
];
