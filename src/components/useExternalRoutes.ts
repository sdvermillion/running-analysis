"use client";

import { useEffect, useState } from "react";
import { FILE_COLORS, type WorkspaceAction } from "@/lib/doc/workspace";
import type { GpxFile } from "@/lib/doc/types";
import {
  EXTERNAL_FILE_PREFIX,
  allowedOrigins,
  hasExternalRequest,
  isAllowedUrl,
  parseExternalRouteParams,
} from "@/lib/externalRoutes";
import { buildGradientProfile } from "@/lib/gpx/buildProfile";
import { gpxErrorMessage, readGpxDocumentUrl, readGpxPointsUrl } from "@/lib/gpx/readGpxFile";
import type { ImportedRoute } from "@/lib/importedRoute";
import { SHARE_FILE_PREFIX, toWorkspaceIds, type ShareSnapshot } from "@/lib/share/snapshot";

export interface ExternalRoutesState {
  // True while a link's files are being fetched.
  loading: boolean;
  error: string | null;
  dismissError: () => void;
}

// Opens what the page URL names (?route=&activity=&type=&name=). The route
// becomes the reference file on the map; each activity becomes an imported
// route, compared against the reference by terrain only (never drawn on the
// map). Runs once, after the saved workspace has been restored, replacing
// anything from an earlier link. The params are then removed from the address
// so a reload doesn't re-fetch.
export function useExternalRoutes(
  dispatch: React.Dispatch<WorkspaceAction>,
  setImportedRoutes: React.Dispatch<React.SetStateAction<ImportedRoute[]>>,
  restored: boolean,
  // A route opened from a share link (/s/<id>), already fetched by the page.
  share?: ShareSnapshot,
  onShareOffset?: (km: number) => void,
): ExternalRoutesState {
  // Starts true when the address carries a request, so the empty state never
  // flashes before the fetch begins (the page renders a blank map until restored anyway).
  const [loading, setLoading] = useState(
    () =>
      share !== undefined ||
      (typeof window !== "undefined" &&
      hasExternalRequest(parseExternalRouteParams(new URLSearchParams(window.location.search)))),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restored) return;
    if (share) {
      // Replaces an earlier share (same id prefix), leaving the viewer's own files and imports alone.
      const { file, importedRoutes } = toWorkspaceIds(share);
      onShareOffset?.(share.layerOffsetKm);
      dispatch({ type: "loadExternal", files: [file], activeId: file.id, prefix: SHARE_FILE_PREFIX });
      setImportedRoutes((current) => [...current.filter((r) => !r.id.startsWith(SHARE_FILE_PREFIX)), ...importedRoutes]);
      // After the dispatches above have been queued, so no frame shows the old workspace.
      queueMicrotask(() => setLoading(false));
      return;
    }
    const request = parseExternalRouteParams(new URLSearchParams(window.location.search));
    if (!hasExternalRequest(request)) return;
    window.history.replaceState(null, "", window.location.pathname);

    const origins = allowedOrigins(process.env.NEXT_PUBLIC_ROUTE_SOURCE_ORIGINS, process.env.NODE_ENV !== "production");
    let cancelled = false;
    (async () => {
      const errors: string[] = [];

      let routeFile: GpxFile | null = null;
      if (request.route) {
        if (!isAllowedUrl(request.route, origins)) {
          errors.push("Challenge route: that link isn't from a trusted source.");
        } else {
          try {
            const doc = await readGpxDocumentUrl(request.route, "Challenge route");
            routeFile = { id: `${EXTERNAL_FILE_PREFIX}route`, color: FILE_COLORS[0], visible: true, ...doc };
          } catch (err) {
            errors.push(`Challenge route: ${gpxErrorMessage(err)}`);
          }
        }
      }

      const imports: ImportedRoute[] = [];
      for (const [i, activity] of request.activities.entries()) {
        if (!isAllowedUrl(activity.url, origins)) {
          errors.push(`${activity.name}: that link isn't from a trusted source.`);
          continue;
        }
        try {
          const { profile, hasElevation } = buildGradientProfile(await readGpxPointsUrl(activity.url));
          imports.push({
            id: `${EXTERNAL_FILE_PREFIX}activity-${i + 1}`,
            name: activity.name,
            source: "gpx",
            activityType: activity.activityType,
            profile,
            hasElevation,
          });
        } catch (err) {
          errors.push(`${activity.name}: ${gpxErrorMessage(err)}`);
        }
      }

      if (cancelled) return;
      if (routeFile) {
        dispatch({ type: "loadExternal", files: [routeFile], activeId: routeFile.id, prefix: EXTERNAL_FILE_PREFIX });
      }
      if (imports.length > 0) {
        setImportedRoutes((current) => [...current.filter((r) => !r.id.startsWith(EXTERNAL_FILE_PREFIX)), ...imports]);
      }
      setError(errors.length > 0 ? errors.join(" ") : null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [restored, dispatch, setImportedRoutes, share, onShareOffset]);

  return { loading, error, dismissError: () => setError(null) };
}
