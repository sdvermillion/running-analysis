import { describe, expect, it } from "vitest";
import type { GpxFile } from "./types";
import { initialWorkspace, workspaceReducer, type WorkspaceAction, type WorkspaceState } from "./workspace";

const file = (id: string): GpxFile => ({
  id,
  name: id,
  color: "#000",
  visible: true,
  segments: [[]],
  waypoints: [],
});

const run = (actions: WorkspaceAction[], from: WorkspaceState = initialWorkspace) =>
  actions.reduce(workspaceReducer, from);

describe("restore", () => {
  it("loads saved files and the active file into a fresh workspace with a clean history", () => {
    const s = run([{ type: "restore", files: [file("a"), file("b")], activeId: "a" }]);
    expect(s.files.map((f) => f.id)).toEqual(["a", "b"]);
    expect(s.activeId).toBe("a");
    expect(s.past).toEqual([]);
    expect(s.future).toEqual([]);
    // Nothing to undo: the restore is the starting point, not an edit.
    expect(run([{ type: "undo" }], s)).toBe(s);
  });

  it("is ignored once the user has opened or changed anything, so a slow load can't overwrite their work", () => {
    const worked = run([{ type: "add", files: [file("mine")] }]);
    expect(run([{ type: "restore", files: [file("a")], activeId: "a" }], worked)).toBe(worked);
    // Even after deleting everything again, the history shows they acted.
    const emptied = run([{ type: "add", files: [file("mine")] }, { type: "remove", id: "mine" }]);
    expect(run([{ type: "restore", files: [file("a")], activeId: "a" }], emptied)).toBe(emptied);
  });

  it("ignores an empty saved workspace", () => {
    expect(run([{ type: "restore", files: [], activeId: null }])).toBe(initialWorkspace);
  });
});

describe("workspaceReducer", () => {
  it("adds files and activates the last one", () => {
    const s = run([{ type: "add", files: [file("a"), file("b")] }]);
    expect(s.files.map((f) => f.id)).toEqual(["a", "b"]);
    expect(s.activeId).toBe("b");
  });

  it("removing the active file activates a neighbour; removing the last leaves none", () => {
    let s = run([{ type: "add", files: [file("a"), file("b"), file("c")] }, { type: "setActive", id: "b" }]);
    s = run([{ type: "remove", id: "b" }], s);
    expect(s.activeId).toBe("c");
    s = run([{ type: "remove", id: "c" }, { type: "remove", id: "a" }], s);
    expect(s.files).toEqual([]);
    expect(s.activeId).toBeNull();
  });

  it("renames (trimmed), ignoring blank or unchanged names", () => {
    const base = run([{ type: "add", files: [file("a")] }]);
    expect(run([{ type: "rename", id: "a", name: "  Loop  " }], base).files[0].name).toBe("Loop");
    expect(run([{ type: "rename", id: "a", name: "   " }], base)).toBe(base);
    expect(run([{ type: "rename", id: "a", name: "a" }], base)).toBe(base);
  });

  it("duplicates after the original and activates the copy", () => {
    const s = run([{ type: "add", files: [file("a"), file("b")] }, { type: "duplicate", id: "a", newId: "a2" }]);
    expect(s.files.map((f) => f.id)).toEqual(["a", "a2", "b"]);
    expect(s.files[1].name).toBe("a (copy)");
    expect(s.activeId).toBe("a2");
  });

  it("moves files and clamps the target index", () => {
    const base = run([{ type: "add", files: [file("a"), file("b"), file("c")] }]);
    expect(run([{ type: "move", id: "a", toIndex: 2 }], base).files.map((f) => f.id)).toEqual(["b", "c", "a"]);
    expect(run([{ type: "move", id: "c", toIndex: -5 }], base).files.map((f) => f.id)).toEqual(["c", "a", "b"]);
  });

  it("undoes and redoes, and a new edit clears the redo stack", () => {
    let s = run([{ type: "add", files: [file("a")] }, { type: "rename", id: "a", name: "x" }]);
    s = run([{ type: "undo" }], s);
    expect(s.files[0].name).toBe("a");
    s = run([{ type: "redo" }], s);
    expect(s.files[0].name).toBe("x");
    s = run([{ type: "undo" }, { type: "rename", id: "a", name: "y" }], s);
    expect(s.future).toEqual([]);
    expect(run([{ type: "redo" }], s)).toBe(s);
  });

  it("keeps visibility and active selection out of undo history", () => {
    const base = run([{ type: "add", files: [file("a"), file("b")] }]);
    const s = run([{ type: "setVisible", id: "a", visible: false }, { type: "setActive", id: "a" }], base);
    expect(s.past).toBe(base.past);
    expect(s.files[0].visible).toBe(false);
  });

  it("undo is a no-op with empty history", () => {
    expect(run([{ type: "undo" }])).toBe(initialWorkspace);
  });
});

describe("editing actions", () => {
  const pt = (x: number) => ({ lat: 0, lon: x, elevationM: null });
  const base = run([{ type: "add", files: [file("a")] }]);

  it("setGeometry replaces the single segment and is undoable", () => {
    const s = run([{ type: "setGeometry", id: "a", points: [pt(0), pt(1)], anchors: [0, 1] }], base);
    expect(s.files[0].segments).toEqual([[pt(0), pt(1)]]);
    expect(s.files[0].anchors).toEqual([0, 1]);
    expect(run([{ type: "undo" }], s).files[0].segments).toEqual([[]]);
  });

  it("setGeometry ignores multi-segment files", () => {
    const multi = run([{ type: "add", files: [{ ...file("m"), segments: [[], []] }] }]);
    expect(run([{ type: "setGeometry", id: "m", points: [pt(0)], anchors: [0] }], multi).files[0].segments).toHaveLength(2);
  });

  it("adds, updates and removes waypoints", () => {
    const w = { lat: 1, lon: 2, elevationM: null, name: "A" };
    let s = run([{ type: "addWaypoint", id: "a", waypoint: w }], base);
    expect(s.files[0].waypoints).toEqual([w]);
    s = run([{ type: "updateWaypoint", id: "a", index: 0, patch: { name: "B", lat: 5 } }], s);
    expect(s.files[0].waypoints[0]).toMatchObject({ name: "B", lat: 5, lon: 2 });
    s = run([{ type: "removeWaypoint", id: "a", index: 0 }], s);
    expect(s.files[0].waypoints).toEqual([]);
  });
});

describe("loadExternal", () => {
  it("replaces earlier link files, keeps the user's own, and clears history", () => {
    const start = run([{ type: "add", files: [file("mine"), file("url:old")] }]);
    const s = run(
      [{ type: "loadExternal", files: [file("url:route"), file("url:a1")], activeId: "url:route", prefix: "url:" }],
      start,
    );
    expect(s.files.map((f) => f.id)).toEqual(["mine", "url:route", "url:a1"]);
    expect(s.activeId).toBe("url:route");
    expect(s.past).toEqual([]);
  });
});

describe("waypoint edits", () => {
  const base = run([
    { type: "add", files: [file("a")] },
    { type: "addWaypoint", id: "a", waypoint: { lat: 0, lon: 0, elevationM: null, name: "W1" } },
  ]);
  const typed = (text: string[], field: "name" | "desc" = "name") =>
    run(text.map((v) => ({ type: "updateWaypoint", id: "a", index: 0, patch: { [field]: v } }) as WorkspaceAction), base);

  it("treats typing in one field as a single undo step", () => {
    const s = typed(["C", "Ca", "Cam", "Camp"]);
    expect(s.files[0].waypoints[0].name).toBe("Camp");
    expect(s.past.length).toBe(base.past.length + 1);
    expect(run([{ type: "undo" }], s).files[0].waypoints[0].name).toBe("W1");
  });

  it("starts a new step when the field changes", () => {
    const s = run([{ type: "updateWaypoint", id: "a", index: 0, patch: { desc: "x" } }], typed(["Camp"]));
    expect(s.past.length).toBe(base.past.length + 2);
  });

  it("starts a new step after another edit, even to the same field", () => {
    const s = run(
      [
        { type: "updateWaypoint", id: "a", index: 0, patch: { name: "A" } },
        { type: "setColor", id: "a", color: "#fff" },
        { type: "updateWaypoint", id: "a", index: 0, patch: { name: "AB" } },
      ],
      base,
    );
    expect(s.past.length).toBe(base.past.length + 3);
  });

  it("keeps picking a type, and moving, as steps of their own", () => {
    const s = run(
      [
        { type: "updateWaypoint", id: "a", index: 0, patch: { sym: "Summit" } },
        { type: "updateWaypoint", id: "a", index: 0, patch: { sym: "Drinking Water" } },
        { type: "updateWaypoint", id: "a", index: 0, patch: { lat: 1, lon: 1 } },
        { type: "updateWaypoint", id: "a", index: 0, patch: { lat: 2, lon: 2 } },
      ],
      base,
    );
    expect(s.past.length).toBe(base.past.length + 4);
    expect(s.files[0].waypoints[0]).toMatchObject({ sym: "Drinking Water", lat: 2 });
  });

  it("does not carry a coalescing edit across undo and redo", () => {
    const s = run([{ type: "undo" }, { type: "redo" }, { type: "updateWaypoint", id: "a", index: 0, patch: { name: "Z" } }], typed(["Y"]));
    expect(s.past.length).toBe(base.past.length + 2);
  });
});

describe("setSegments", () => {
  it("replaces the geometry and anchors as one undo step", () => {
    const start = run([{ type: "add", files: [{ ...file("a"), segments: [[{ lat: 0, lon: 0, elevationM: null }]] }] }]);
    const seg = [[{ lat: 1, lon: 1, elevationM: null }, { lat: 2, lon: 2, elevationM: null }]];
    const s = run([{ type: "setSegments", id: "a", segments: seg, anchors: [0, 1] }], start);
    expect(s.files[0].segments).toBe(seg);
    expect(s.files[0].anchors).toEqual([0, 1]);
    expect(run([{ type: "undo" }], s).files).toEqual(start.files);
  });
});
