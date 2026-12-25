import type { GpxPoint } from "@/lib/gpx/parseGpx";
import { mergeFiles } from "./merge";
import { cropFile, splitFile, splitFileMany } from "./slice";
import type { GpxFile, GpxWaypoint } from "./types";

// Per-file line colors on the map, cycled by add order.
export const FILE_COLORS = ["#e03910", "#0ea5e9", "#f59e0b", "#10b981", "#d946ef", "#6366f1"];

const HISTORY_LIMIT = 100;

// Waypoint fields edited by typing.
const TEXT_FIELDS = ["name", "desc"];

interface Snapshot {
  files: GpxFile[];
  activeId: string | null;
}

export interface WorkspaceState extends Snapshot {
  past: Snapshot[];
  future: Snapshot[];
  // Set by an edit that a following edit of the same kind should join rather
  // than stack on the undo history (typing in a waypoint's name field).
  // Cleared by anything else that is recorded.
  coalesceKey?: string;
}

export type WorkspaceAction =
  | { type: "add"; files: GpxFile[] }
  | { type: "remove"; id: string }
  | { type: "rename"; id: string; name: string }
  | { type: "duplicate"; id: string; newId: string }
  | { type: "move"; id: string; toIndex: number }
  // Joins the files named by `ids`, in that order, into a new file added after
  // the last of them. The originals are kept.
  | { type: "merge"; ids: string[]; newId: string }
  | { type: "setColor"; id: string; color: string }
  | { type: "setVisible"; id: string; visible: boolean }
  | { type: "setActive"; id: string }
  | { type: "setGeometry"; id: string; points: GpxPoint[]; anchors: number[] }
  // Replaces a file's geometry wholesale (point reduction): any number of
  // segments, anchors only for a single line.
  | { type: "setSegments"; id: string; segments: GpxPoint[][]; anchors?: number[] }
  // Trims the file to the stretch between two distances along it, dropping
  // the waypoints outside it. Ignored if nothing would be left.
  | { type: "crop"; id: string; startKm: number; endKm: number }
  // Replaces the file with two files cut at a distance along it (ids for the
  // two new files), the first becoming active.
  | { type: "split"; id: string; atKm: number; ids: [string, string] }
  // Like split, at several distances at once (one undo step). `ids` has one id
  // per resulting piece (cuts + 1).
  | { type: "splitMany"; id: string; atKms: number[]; ids: string[] }
  | { type: "addWaypoint"; id: string; waypoint: GpxWaypoint }
  | { type: "updateWaypoint"; id: string; index: number; patch: Partial<GpxWaypoint> }
  | { type: "removeWaypoint"; id: string; index: number }
  | { type: "restore"; files: GpxFile[]; activeId: string | null }
  // Files opened from a link: replaces any files from an earlier link (ids start with `prefix`).
  | { type: "loadExternal"; files: GpxFile[]; activeId: string; prefix: string }
  | { type: "undo" }
  | { type: "redo" };

export const initialWorkspace: WorkspaceState = { files: [], activeId: null, past: [], future: [] };

export function nextFileColor(files: GpxFile[]): string {
  return FILE_COLORS[files.length % FILE_COLORS.length];
}

// Records the current state for undo, then applies `next`. Visibility and the
// active selection are view state, so they bypass history.
function commit(state: WorkspaceState, next: Snapshot): WorkspaceState {
  const past = [...state.past, { files: state.files, activeId: state.activeId }].slice(-HISTORY_LIMIT);
  return { ...next, past, future: [] };
}

export function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  const { files, activeId } = state;
  switch (action.type) {
    case "add": {
      if (action.files.length === 0) return state;
      return commit(state, { files: [...files, ...action.files], activeId: action.files[action.files.length - 1].id });
    }
    case "loadExternal": {
      const kept = files.filter((f) => !f.id.startsWith(action.prefix));
      return { files: [...kept, ...action.files], activeId: action.activeId, past: [], future: [] };
    }
    case "remove": {
      const idx = files.findIndex((f) => f.id === action.id);
      if (idx === -1) return state;
      const rest = files.filter((f) => f.id !== action.id);
      const nextActive = activeId === action.id ? (rest[Math.min(idx, rest.length - 1)]?.id ?? null) : activeId;
      return commit(state, { files: rest, activeId: nextActive });
    }
    case "rename": {
      const name = action.name.trim();
      if (!name || !files.some((f) => f.id === action.id && f.name !== name)) return state;
      return commit(state, { files: files.map((f) => (f.id === action.id ? { ...f, name } : f)), activeId });
    }
    case "duplicate": {
      const idx = files.findIndex((f) => f.id === action.id);
      if (idx === -1) return state;
      const copy: GpxFile = { ...files[idx], id: action.newId, name: `${files[idx].name} (copy)` };
      return commit(state, { files: [...files.slice(0, idx + 1), copy, ...files.slice(idx + 1)], activeId: copy.id });
    }
    case "merge": {
      const sources = [...new Set(action.ids)].flatMap((id) => files.find((f) => f.id === id) ?? []);
      if (sources.length < 2) return state;
      const merged = mergeFiles(sources, action.newId, nextFileColor(files));
      const lastIdx = Math.max(...sources.map((f) => files.indexOf(f)));
      return commit(state, {
        files: [...files.slice(0, lastIdx + 1), merged, ...files.slice(lastIdx + 1)],
        activeId: merged.id,
      });
    }
    case "move": {
      const from = files.findIndex((f) => f.id === action.id);
      const to = Math.max(0, Math.min(files.length - 1, action.toIndex));
      if (from === -1 || from === to) return state;
      const next = [...files];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return commit(state, { files: next, activeId });
    }
    case "setColor":
      return commit(state, {
        files: files.map((f) => (f.id === action.id ? { ...f, color: action.color } : f)),
        activeId,
      });
    case "setVisible":
      return { ...state, files: files.map((f) => (f.id === action.id ? { ...f, visible: action.visible } : f)) };
    case "setActive":
      return files.some((f) => f.id === action.id) ? { ...state, activeId: action.id } : state;
    case "setGeometry":
      return commit(state, {
        files: files.map((f) =>
          f.id === action.id && f.segments.length === 1
            ? { ...f, segments: [action.points], anchors: action.anchors }
            : f,
        ),
        activeId,
      });
    case "addWaypoint":
      return commit(state, {
        files: files.map((f) =>
          f.id === action.id ? { ...f, waypoints: [...f.waypoints, action.waypoint] } : f,
        ),
        activeId,
      });
    case "updateWaypoint": {
      const next = {
        files: files.map((f) =>
          f.id === action.id
            ? { ...f, waypoints: f.waypoints.map((w, i) => (i === action.index ? { ...w, ...action.patch } : w)) }
            : f,
        ),
        activeId,
      };
      // Typing into one field is one undo step, not one per keystroke. Moving
      // a waypoint, or picking its type, is always a step of its own.
      const keys = Object.keys(action.patch);
      const key =
        keys.length === 1 && TEXT_FIELDS.includes(keys[0]) ? `wpt:${action.id}:${action.index}:${keys[0]}` : undefined;
      if (key && key === state.coalesceKey && state.past.length > 0) return { ...state, ...next };
      return { ...commit(state, next), coalesceKey: key };
    }
    case "setSegments":
      return commit(state, {
        files: files.map((f) =>
          f.id === action.id ? { ...f, segments: action.segments, anchors: action.anchors } : f,
        ),
        activeId,
      });
    case "crop": {
      const file = files.find((f) => f.id === action.id);
      const cropped = file && cropFile(file, action.startKm, action.endKm);
      if (!cropped) return state;
      return commit(state, { files: files.map((f) => (f === file ? cropped : f)), activeId });
    }
    case "split": {
      const idx = files.findIndex((f) => f.id === action.id);
      const pieces = idx === -1 ? null : splitFile(files[idx], action.atKm, action.ids);
      if (!pieces) return state;
      return commit(state, {
        files: [...files.slice(0, idx), ...pieces, ...files.slice(idx + 1)],
        activeId: pieces[0].id,
      });
    }
    case "splitMany": {
      const idx = files.findIndex((f) => f.id === action.id);
      const pieces = idx === -1 ? null : splitFileMany(files[idx], action.atKms, action.ids);
      if (!pieces) return state;
      return commit(state, {
        files: [...files.slice(0, idx), ...pieces, ...files.slice(idx + 1)],
        activeId: pieces[0].id,
      });
    }
    case "removeWaypoint":
      return commit(state, {
        files: files.map((f) =>
          f.id === action.id ? { ...f, waypoints: f.waypoints.filter((_, i) => i !== action.index) } : f,
        ),
        activeId,
      });
    // Loads a saved workspace at startup. Undo history is not saved (it can be
    // many times the size of the files), so a restored workspace starts with a
    // clean history. Ignored once the user has done anything, so a slow load
    // can never overwrite their work.
    case "restore": {
      if (files.length > 0 || state.past.length > 0 || state.future.length > 0) return state;
      if (action.files.length === 0) return state;
      return { files: action.files, activeId: action.activeId, past: [], future: [] };
    }
    case "undo": {
      const prev = state.past[state.past.length - 1];
      if (!prev) return state;
      return { ...prev, past: state.past.slice(0, -1), future: [{ files, activeId }, ...state.future] };
    }
    case "redo": {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { ...next, past: [...state.past, { files, activeId }], future: rest };
    }
  }
}
