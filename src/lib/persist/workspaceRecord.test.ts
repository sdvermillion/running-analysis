import { describe, expect, it } from "vitest";
import type { GpxFile } from "@/lib/doc/types";
import { initialWorkspace, workspaceReducer } from "@/lib/doc/workspace";
import {
  WORKSPACE_SCHEMA_VERSION,
  describeStorageError,
  parseWorkspaceRecord,
  toWorkspaceRecord,
} from "./workspaceRecord";

const file = (id: string): GpxFile => ({
  id,
  name: id,
  color: "#0ea5e9",
  visible: false,
  segments: [[{ lat: 1, lon: 2, elevationM: 3, time: "2026-01-01T00:00:00Z" }]],
  anchors: [0],
  waypoints: [{ lat: 1, lon: 2, elevationM: null, name: "Water", desc: "tap" }],
});

describe("toWorkspaceRecord", () => {
  it("keeps files, order, colors, visibility, waypoints and the active file, but not history", () => {
    const state = workspaceReducer(initialWorkspace, {
      type: "add",
      files: [file("a"), file("b")],
    });
    expect(state.past.length).toBe(1);
    const record = toWorkspaceRecord(state, new Date("2026-12-21T00:00:00Z"));
    expect(record).toEqual({
      version: WORKSPACE_SCHEMA_VERSION,
      savedAt: "2026-12-21T00:00:00.000Z",
      activeId: "b",
      files: state.files,
      importedRoutes: [],
    });
    expect(record).not.toHaveProperty("past");
    expect(record).not.toHaveProperty("future");
  });

  it("survives a JSON round trip unchanged", () => {
    const state = workspaceReducer(initialWorkspace, {
      type: "add",
      files: [file("a")],
    });
    const record = toWorkspaceRecord(state);
    expect(JSON.parse(JSON.stringify(record))).toEqual(record);
  });
});

describe("parseWorkspaceRecord", () => {
  const saved = (files: GpxFile[], activeId: string | null) =>
    JSON.parse(JSON.stringify(toWorkspaceRecord({ files, activeId })));

  it("round-trips what toWorkspaceRecord wrote", () => {
    const record = saved([file("a"), file("b")], "a");
    expect(parseWorkspaceRecord(record)).toEqual({ files: [file("a"), file("b")], activeId: "a", importedRoutes: [] });
  });

  it("falls back to the last file when the active id is missing or dangling", () => {
    expect(parseWorkspaceRecord(saved([file("a"), file("b")], "zzz"))?.activeId).toBe("b");
    expect(parseWorkspaceRecord(saved([file("a"), file("b")], null))?.activeId).toBe("b");
    expect(parseWorkspaceRecord(saved([], null))).toEqual({ files: [], activeId: null, importedRoutes: [] });
  });

  it("ignores anything that is not a record of this schema version", () => {
    const ok = saved([file("a")], "a");
    expect(parseWorkspaceRecord(null)).toBeNull();
    expect(parseWorkspaceRecord(undefined)).toBeNull();
    expect(parseWorkspaceRecord("nope")).toBeNull();
    expect(parseWorkspaceRecord([ok])).toBeNull();
    expect(parseWorkspaceRecord({ ...ok, version: WORKSPACE_SCHEMA_VERSION + 1 })).toBeNull();
    expect(parseWorkspaceRecord({ ...ok, version: 0 })).toBeNull();
    const unversioned = { ...ok };
    delete unversioned.version;
    expect(parseWorkspaceRecord(unversioned)).toBeNull();
  });

  it("ignores the whole record when any file is malformed", () => {
    const bad = (patch: Record<string, unknown>) =>
      saved([file("a"), { ...file("b"), ...patch } as GpxFile], "a");
    expect(parseWorkspaceRecord(bad({ id: 5 }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ id: "" }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ visible: "yes" }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ segments: "x" }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ segments: [[{ lat: 1, lon: 2 }]] }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ segments: [[{ lat: 999, lon: 2, elevationM: 0 }]] }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ segments: [[{ lat: NaN, lon: 2, elevationM: 0 }]] }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ anchors: ["0"] }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ waypoints: [{ lat: 1, lon: 2, elevationM: null }] }))).toBeNull();
    expect(parseWorkspaceRecord(bad({ waypoints: null }))).toBeNull();
  });

  it("keeps a waypoint's symbol and rejects one that is not text", () => {
    const withSym = { ...file("a"), waypoints: [{ lat: 1, lon: 2, elevationM: null, name: "Spring", sym: "Drinking Water" }] };
    expect(parseWorkspaceRecord(saved([withSym], "a"))?.files[0].waypoints[0].sym).toBe("Drinking Water");
    const bad = { ...file("a"), waypoints: [{ lat: 1, lon: 2, elevationM: null, name: "x", sym: 4 }] } as unknown as GpxFile;
    expect(parseWorkspaceRecord(saved([bad], "a"))).toBeNull();
  });

  const route = (id: string) => ({
    id,
    name: "Morning run",
    source: "gpx" as const,
    activityType: "run" as const,
    hasElevation: true,
    profile: [
      { km: 0, gradientPercent: 0, elevationM: 100 },
      { km: 1, gradientPercent: 2.5, elevationM: 125 },
    ],
  });

  it("restores imported routes in order, and treats a record without them as having none", () => {
    const withImports = JSON.parse(
      JSON.stringify(toWorkspaceRecord({ files: [file("a")], activeId: "a", importedRoutes: [route("r1"), route("r2")] })),
    );
    expect(parseWorkspaceRecord(withImports)?.importedRoutes.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(parseWorkspaceRecord(withImports)?.importedRoutes[0]).toEqual(route("r1"));
    // Saved before imports were persisted.
    const older = saved([file("a")], "a");
    delete older.importedRoutes;
    expect(parseWorkspaceRecord(older)).toEqual({ files: [file("a")], activeId: "a", importedRoutes: [] });
  });

  it("drops damaged imports on their own, keeping the files", () => {
    const base = saved([file("a")], "a");
    const keepsFiles = (importedRoutes: unknown) => {
      const parsed = parseWorkspaceRecord({ ...base, importedRoutes });
      expect(parsed?.files.map((f) => f.id)).toEqual(["a"]);
      expect(parsed?.importedRoutes).toEqual([]);
    };
    keepsFiles("nope");
    keepsFiles([{ ...route("r1"), activityType: "bike" }]);
    keepsFiles([{ ...route("r1"), profile: [{ km: 0 }] }]);
    keepsFiles([{ ...route("r1"), profile: [{ km: NaN, gradientPercent: 0, elevationM: 0 }] }]);
    keepsFiles([route("r1"), route("r1")]);
    keepsFiles([route("r1"), { id: "r2" }]);
  });

  it("ignores a record with duplicate file ids", () => {
    expect(parseWorkspaceRecord(saved([file("a"), file("a")], "a"))).toBeNull();
  });
});

describe("describeStorageError", () => {
  it("names a full disk, an unavailable store, and anything else", () => {
    expect(describeStorageError(new DOMException("x", "QuotaExceededError"))).toMatch(/storage is full/);
    expect(describeStorageError(new DOMException("x", "SecurityError"))).toMatch(/private mode/);
    expect(describeStorageError(new Error("boom"))).toMatch(/Couldn't save/);
    expect(describeStorageError(undefined)).toMatch(/Couldn't save/);
  });
});
