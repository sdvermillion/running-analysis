import { describe, expect, it } from "vitest";
import type { GpxFile } from "@/lib/doc/types";
import { initialWorkspace, workspaceReducer } from "@/lib/doc/workspace";
import { WORKSPACE_SCHEMA_VERSION, describeStorageError, toWorkspaceRecord } from "./workspaceRecord";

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

describe("describeStorageError", () => {
  it("names a full disk, an unavailable store, and anything else", () => {
    expect(describeStorageError(new DOMException("x", "QuotaExceededError"))).toMatch(/storage is full/);
    expect(describeStorageError(new DOMException("x", "SecurityError"))).toMatch(/private mode/);
    expect(describeStorageError(new Error("boom"))).toMatch(/Couldn't save/);
    expect(describeStorageError(undefined)).toMatch(/Couldn't save/);
  });
});
