import { describe, expect, it } from "vitest";
import { mergeFiles, mergedName } from "./merge";
import type { GpxFile } from "./types";
import { initialWorkspace, workspaceReducer, type WorkspaceAction } from "./workspace";

const pt = (lon: number) => ({ lat: 0, lon, elevationM: null });
const file = (id: string, lons: number[][], extra: Partial<GpxFile> = {}): GpxFile => ({
  id,
  name: id,
  color: "#000",
  visible: true,
  segments: lons.map((s) => s.map(pt)),
  waypoints: [],
  ...extra,
});

describe("mergeFiles", () => {
  it("joins single-line files in the given order into one editable line", () => {
    const m = mergeFiles([file("b", [[5, 6]]), file("a", [[0, 1, 2]])], "m", "#fff");
    expect(m.segments).toHaveLength(1);
    expect(m.segments[0].map((p) => p.lon)).toEqual([5, 6, 0, 1, 2]);
    expect(m.anchors).toEqual([0, 1, 2, 4]);
    expect(m).toMatchObject({ id: "m", color: "#fff", visible: true, name: "b + a" });
  });

  it("carries over each file's own anchors", () => {
    const m = mergeFiles([file("a", [[0, 1, 2, 3]], { anchors: [0, 2, 3] }), file("b", [[8, 9]])], "m", "#fff");
    expect(m.anchors).toEqual([0, 2, 3, 4, 5]);
  });

  it("does not double a joint where one file ends where the next starts", () => {
    const m = mergeFiles([file("a", [[0, 1]]), file("b", [[1, 2, 3]], { anchors: [0, 1, 2] })], "m", "#fff");
    expect(m.segments[0].map((p) => p.lon)).toEqual([0, 1, 2, 3]);
    expect(m.anchors).toEqual([0, 1, 2, 3]);
  });

  it("keeps anchors strictly increasing and ending on the last vertex", () => {
    const m = mergeFiles([file("a", [[0, 1]]), file("b", [[1, 2]]), file("c", [[2, 3]])], "m", "#fff");
    const n = m.segments[0].length;
    expect(m.anchors![0]).toBe(0);
    expect(m.anchors![m.anchors!.length - 1]).toBe(n - 1);
    expect(m.anchors!.every((a, i) => i === 0 || a > m.anchors![i - 1])).toBe(true);
  });

  it("keeps every segment, without anchors, when a source has several", () => {
    const m = mergeFiles([file("a", [[0, 1], [5, 6]]), file("b", [[9, 10]])], "m", "#fff");
    expect(m.segments.map((s) => s.map((p) => p.lon))).toEqual([[0, 1], [5, 6], [9, 10]]);
    expect(m.anchors).toBeUndefined();
  });

  it("keeps waypoints from all sources, in order", () => {
    const w = (name: string) => ({ lat: 0, lon: 0, elevationM: null, name });
    const m = mergeFiles(
      [file("a", [[0, 1]], { waypoints: [w("x"), w("y")] }), file("b", [[2, 3]], { waypoints: [w("z")] })],
      "m",
      "#fff",
    );
    expect(m.waypoints.map((p) => p.name)).toEqual(["x", "y", "z"]);
  });

  it("does not modify its sources", () => {
    const a = file("a", [[0, 1]]);
    const before = JSON.stringify(a);
    mergeFiles([a, file("b", [[2, 3]])], "m", "#fff");
    expect(JSON.stringify(a)).toBe(before);
  });

  it("names the result", () => {
    expect(mergedName([file("A", [[0]]), file("B", [[0]])])).toBe("A + B");
    expect(mergedName([file("A", [[0]]), file("B", [[0]]), file("C", [[0]])])).toBe("A + 2 more");
  });
});

describe("merge action", () => {
  const run = (actions: WorkspaceAction[]) => actions.reduce(workspaceReducer, initialWorkspace);
  const base = run([{ type: "add", files: [file("a", [[0, 1]]), file("b", [[2, 3]]), file("c", [[4, 5]])] }]);
  const merge = (ids: string[]) => workspaceReducer(base, { type: "merge", ids, newId: "m" });

  it("adds the merged file after the last source, keeps the originals and activates it", () => {
    const s = merge(["c", "a"]);
    expect(s.files.map((f) => f.id)).toEqual(["a", "b", "c", "m"]);
    expect(s.files[3].segments[0].map((p) => p.lon)).toEqual([4, 5, 0, 1]);
    expect(s.activeId).toBe("m");
  });

  it("places the result right after the furthest source", () => {
    expect(merge(["a", "b"]).files.map((f) => f.id)).toEqual(["a", "b", "m", "c"]);
  });

  it("is a single undo step", () => {
    const s = merge(["a", "b", "c"]);
    const undone = workspaceReducer(s, { type: "undo" });
    expect(undone.files).toEqual(base.files);
    expect(undone.activeId).toBe(base.activeId);
  });

  it("needs two distinct, existing files", () => {
    expect(merge(["a"])).toBe(base);
    expect(merge(["a", "a"])).toBe(base);
    expect(merge(["a", "nope"])).toBe(base);
  });
});
