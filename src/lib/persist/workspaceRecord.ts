import type { GpxFile } from "@/lib/doc/types";
import type { WorkspaceState } from "@/lib/doc/workspace";

// Bump when the shape below changes; the restore step ignores records whose
// version it doesn't know.
export const WORKSPACE_SCHEMA_VERSION = 1;

// What is written to IndexedDB: files (with their colors, order, visibility
// and waypoints) and the active file. Undo history is deliberately left out:
// it can be many times the size of the files themselves.
export interface WorkspaceRecord {
  version: typeof WORKSPACE_SCHEMA_VERSION;
  savedAt: string;
  activeId: string | null;
  files: GpxFile[];
}

export function toWorkspaceRecord(
  state: Pick<WorkspaceState, "files" | "activeId">,
  now = new Date(),
): WorkspaceRecord {
  return {
    version: WORKSPACE_SCHEMA_VERSION,
    savedAt: now.toISOString(),
    activeId: state.activeId,
    files: state.files,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isElevation = (v: unknown) => v === null || isNum(v);

function isPoint(v: unknown): boolean {
  return (
    isObject(v) &&
    isNum(v.lat) &&
    Math.abs(v.lat) <= 90 &&
    isNum(v.lon) &&
    Math.abs(v.lon) <= 180 &&
    isElevation(v.elevationM) &&
    (v.time === undefined || typeof v.time === "string")
  );
}

function isWaypoint(v: unknown): boolean {
  return (
    isObject(v) &&
    isNum(v.lat) &&
    isNum(v.lon) &&
    isElevation(v.elevationM) &&
    typeof v.name === "string" &&
    (v.desc === undefined || typeof v.desc === "string")
  );
}

function isFile(v: unknown): v is GpxFile {
  return (
    isObject(v) &&
    typeof v.id === "string" &&
    v.id !== "" &&
    typeof v.name === "string" &&
    typeof v.color === "string" &&
    typeof v.visible === "boolean" &&
    Array.isArray(v.segments) &&
    v.segments.every((seg) => Array.isArray(seg) && seg.every(isPoint)) &&
    (v.anchors === undefined || (Array.isArray(v.anchors) && v.anchors.every(isNum))) &&
    Array.isArray(v.waypoints) &&
    v.waypoints.every(isWaypoint)
  );
}

// Checks something read back from IndexedDB before it is trusted. Anything
// that isn't a record this version wrote (unknown or older schema, missing or
// mistyped fields, duplicate file ids) gives null: the saved data is ignored
// and simply overwritten by the next save, never half-applied. A dangling
// activeId falls back to the last file.
export function parseWorkspaceRecord(value: unknown): Pick<WorkspaceRecord, "files" | "activeId"> | null {
  if (!isObject(value) || value.version !== WORKSPACE_SCHEMA_VERSION) return null;
  const { files, activeId } = value;
  if (!Array.isArray(files) || !files.every(isFile)) return null;
  if (new Set(files.map((f) => f.id)).size !== files.length) return null;
  if (activeId !== null && typeof activeId !== "string") return null;
  const active = files.some((f) => f.id === activeId) ? (activeId as string) : (files[files.length - 1]?.id ?? null);
  return { files, activeId: active };
}

// A short, user-facing reason for a failed save.
export function describeStorageError(error: unknown): string {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "QuotaExceededError") {
    return "Your browser's storage is full, so your changes aren't being saved. Export your files to keep them.";
  }
  if (name === "SecurityError" || name === "InvalidStateError" || name === "UnsupportedError") {
    return "Your browser isn't allowing local storage here (private mode?), so your changes won't be saved after a refresh.";
  }
  return "Couldn't save your changes in this browser. Export your files to keep them.";
}
