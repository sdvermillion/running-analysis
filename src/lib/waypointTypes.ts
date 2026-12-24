import type { GpxWaypoint } from "@/lib/doc/types";

// What a waypoint is, which decides its map icon. The type is stored on the
// waypoint as the GPX <sym> text, so it survives export and is what a watch or
// other app reads. The names are the standard Garmin symbol names where one
// exists, so those devices show a matching icon; "Aid Station" has no Garmin
// equivalent and is ours, which other apps will show as a plain pin.
export interface WaypointType {
  id: string;
  label: string;
  sym: string;
}

export const WAYPOINT_TYPES: WaypointType[] = [
  { id: "water", label: "Water", sym: "Drinking Water" },
  { id: "aid", label: "Aid station", sym: "Aid Station" },
  { id: "food", label: "Food", sym: "Restaurant" },
  { id: "first-aid", label: "First aid", sym: "First Aid" },
  { id: "summit", label: "Summit", sym: "Summit" },
  { id: "viewpoint", label: "Viewpoint", sym: "Scenic Area" },
  { id: "camp", label: "Campsite", sym: "Campground" },
  { id: "parking", label: "Parking", sym: "Parking Area" },
  { id: "danger", label: "Danger", sym: "Danger Area" },
];

// The known type for a waypoint, or undefined for a plain waypoint or one
// whose symbol is something else (which is kept as it is, just drawn as a pin).
export function waypointType(w: Pick<GpxWaypoint, "sym">): WaypointType | undefined {
  const sym = w.sym?.trim().toLowerCase();
  return sym ? WAYPOINT_TYPES.find((t) => t.sym.toLowerCase() === sym) : undefined;
}
