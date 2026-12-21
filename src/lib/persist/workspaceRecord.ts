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
