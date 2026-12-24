import type { GpxFile } from "@/lib/doc/types";
import type { WorkspaceState } from "@/lib/doc/workspace";
import type { ImportedRoute } from "@/lib/importedRoute";

// Bump when a change to the shape below would make older records unreadable;
// the restore step ignores records whose version it doesn't know. Adding an
// optional field (like importedRoutes) doesn't need a bump: older records
// simply lack it.
export const WORKSPACE_SCHEMA_VERSION = 1;

// What is written to IndexedDB: files (with their colors, order, visibility
// and waypoints), the active file and the imported routes, in track order.
// Undo history is deliberately left out: it can be many times the size of the
// files themselves.
export interface WorkspaceRecord {
  version: typeof WORKSPACE_SCHEMA_VERSION;
  savedAt: string;
  activeId: string | null;
  files: GpxFile[];
  // Absent in records saved before imports were persisted.
  importedRoutes?: ImportedRoute[];
}

export function toWorkspaceRecord(
  state: Pick<WorkspaceState, "files" | "activeId"> & { importedRoutes?: ImportedRoute[] },
  now = new Date(),
): WorkspaceRecord {
  return {
    version: WORKSPACE_SCHEMA_VERSION,
    savedAt: now.toISOString(),
    activeId: state.activeId,
    files: state.files,
    importedRoutes: state.importedRoutes ?? [],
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
    (v.desc === undefined || typeof v.desc === "string") &&
    (v.sym === undefined || typeof v.sym === "string")
  );
}

export function isFile(v: unknown): v is GpxFile {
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

function isImportedRoute(v: unknown): v is ImportedRoute {
  return (
    isObject(v) &&
    typeof v.id === "string" &&
    v.id !== "" &&
    typeof v.name === "string" &&
    v.source === "gpx" &&
    (v.activityType === "run" || v.activityType === "walk") &&
    typeof v.hasElevation === "boolean" &&
    Array.isArray(v.profile) &&
    v.profile.every((p) => isObject(p) && isNum(p.km) && isNum(p.gradientPercent) && isNum(p.elevationM))
  );
}

// Imports are optional extras: if they are missing or damaged they are dropped
// on their own, without costing the user their files.
export function parseImportedRoutes(value: unknown): ImportedRoute[] {
  if (!Array.isArray(value) || !value.every(isImportedRoute)) return [];
  return new Set(value.map((r) => r.id)).size === value.length ? value : [];
}

// Checks something read back from IndexedDB before it is trusted. Anything
// that isn't a record this version wrote (unknown or older schema, missing or
// mistyped fields, duplicate file ids) gives null: the saved data is ignored
// and simply overwritten by the next save, never half-applied. A dangling
// activeId falls back to the last file.
export function parseWorkspaceRecord(
  value: unknown,
): (Pick<WorkspaceRecord, "files" | "activeId"> & { importedRoutes: ImportedRoute[] }) | null {
  if (!isObject(value) || value.version !== WORKSPACE_SCHEMA_VERSION) return null;
  const { files, activeId } = value;
  if (!Array.isArray(files) || !files.every(isFile)) return null;
  if (new Set(files.map((f) => f.id)).size !== files.length) return null;
  if (activeId !== null && typeof activeId !== "string") return null;
  const active = files.some((f) => f.id === activeId) ? (activeId as string) : (files[files.length - 1]?.id ?? null);
  return { files, activeId: active, importedRoutes: parseImportedRoutes(value.importedRoutes) };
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
