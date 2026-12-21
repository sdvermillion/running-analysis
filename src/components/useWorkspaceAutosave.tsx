"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { initialWorkspace, type WorkspaceState } from "@/lib/doc/workspace";
import type { ImportedRoute } from "@/lib/importedRoute";
import { createAutosaver, type Autosaver } from "@/lib/persist/autosaver";
import { describeStorageError, toWorkspaceRecord, type WorkspaceRecord } from "@/lib/persist/workspaceRecord";
import { saveWorkspaceRecord } from "@/lib/persist/workspaceStore";

// Saves the workspace to IndexedDB, debounced, after each change to the files
// the active file or the imported routes. Nothing leaves the browser. A failed save returns a
// non-blocking, dismissible notice to render; the next successful save clears it.
// `enabled` stays false until the saved workspace has been read back, so an
// early change can't overwrite it.
export function useWorkspaceAutosave(
  ws: Pick<WorkspaceState, "files" | "activeId">,
  importedRoutes: ImportedRoute[],
  enabled = true,
) {
  const [error, setError] = useState<string | null>(null);
  const saver = useRef<Autosaver<WorkspaceRecord> | null>(null);

  useEffect(() => {
    const instance = createAutosaver<WorkspaceRecord>({
      save: saveWorkspaceRecord,
      onSaved: () => setError(null),
      onError: (e) => setError(describeStorageError(e)),
    });
    saver.current = instance;
    // Browsers may skip the debounce timer when a tab is closed or backgrounded.
    const onHide = () => {
      if (document.visibilityState === "hidden") instance.flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", instance.flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", instance.flush);
      instance.flush();
      saver.current = null;
    };
  }, []);

  useEffect(() => {
    // The empty starting state is not a change; saving it would overwrite
    // what an earlier visit stored before it can be restored.
    if (!enabled) return;
    if (ws.files === initialWorkspace.files && ws.activeId === initialWorkspace.activeId && importedRoutes.length === 0) {
      return;
    }
    saver.current?.schedule(toWorkspaceRecord({ files: ws.files, activeId: ws.activeId, importedRoutes }));
  }, [enabled, ws.files, ws.activeId, importedRoutes]);

  if (!error) return null;
  return (
    <div
      role="status"
      className="panel animate-in fade-in-0 fixed top-[calc(max(0.75rem,env(safe-area-inset-top))+7rem)] right-16 left-[4.5rem] z-20 flex items-start gap-2 p-3 text-xs sm:top-24 sm:right-auto sm:left-[408px] sm:w-[360px]"
    >
      <p className="text-destructive min-w-0 flex-1">{error}</p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setError(null)}
        className="text-muted-foreground hover:text-foreground -m-2 grid size-11 shrink-0 place-items-center sm:size-8"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
