"use client";

import { useEffect, useState } from "react";
import type { WorkspaceAction } from "@/lib/doc/workspace";
import type { ImportedRoute } from "@/lib/importedRoute";
import { parseWorkspaceRecord } from "@/lib/persist/workspaceRecord";
import { loadWorkspaceRecord } from "@/lib/persist/workspaceStore";

// Loads the workspace saved in this browser once, on startup, and restores it.
// Returns true once the attempt has finished (restored, nothing saved, or
// unreadable), so the caller can hold off showing the empty state and keep
// autosave from overwriting the stored workspace before it has been read.
// Missing, corrupt or outdated data is ignored; it is overwritten by the next save.
export function useRestoreWorkspace(
  dispatch: React.Dispatch<WorkspaceAction>,
  setImportedRoutes: React.Dispatch<React.SetStateAction<ImportedRoute[]>>,
): boolean {
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadWorkspaceRecord()
      .then((raw) => {
        const saved = parseWorkspaceRecord(raw);
        if (!saved || cancelled) return;
        // Like the files, ignored if the user has already imported something.
        setImportedRoutes((current) => (current.length > 0 ? current : saved.importedRoutes));
        dispatch({ type: "restore", files: saved.files, activeId: saved.activeId });
      })
      .catch(() => {
        // Storage unavailable (private mode, blocked): start empty. The autosave
        // notice reports it if saving fails too.
      })
      .finally(() => {
        if (!cancelled) setDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, setImportedRoutes]);

  return done;
}
