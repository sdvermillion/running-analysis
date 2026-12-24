import { describe, expect, it } from "vitest";
import { WAYPOINT_TYPES, waypointType } from "./waypointTypes";

describe("waypointType", () => {
  it("finds a type by its symbol, ignoring case and spacing", () => {
    expect(waypointType({ sym: "Drinking Water" })?.id).toBe("water");
    expect(waypointType({ sym: "  drinking water " })?.id).toBe("water");
  });

  it("returns undefined for no symbol or an unknown one", () => {
    expect(waypointType({})).toBeUndefined();
    expect(waypointType({ sym: "Flag, Blue" })).toBeUndefined();
  });

  it("has unique ids and symbols", () => {
    expect(new Set(WAYPOINT_TYPES.map((t) => t.id)).size).toBe(WAYPOINT_TYPES.length);
    expect(new Set(WAYPOINT_TYPES.map((t) => t.sym.toLowerCase())).size).toBe(WAYPOINT_TYPES.length);
  });
});
