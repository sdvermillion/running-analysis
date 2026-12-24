import type { GpxFile } from "@/lib/doc/types";
import type { ImportedRoute } from "@/lib/importedRoute";
import { isFile, parseImportedRoutes } from "@/lib/persist/workspaceRecord";

// What a share link opens: the reference route, optionally the imported routes
// compared against it, and where the imports start on the reference. Immutable
// once made; it expires.
export const SHARE_SCHEMA_VERSION = 1;
export const SHARE_TTL_DAYS = 90;
// Compressed upload cap (Vercel's request body limit is 4.5 MB) and the cap on
// what it may expand to, so a crafted body can't balloon in memory.
export const MAX_SHARE_COMPRESSED_BYTES = 4 * 1024 * 1024;
export const MAX_SHARE_JSON_BYTES = 24 * 1024 * 1024;
export const SHARE_FILE_PREFIX = "share:";

export interface ShareSnapshot {
  version: typeof SHARE_SCHEMA_VERSION;
  createdAt: string;
  expiresAt: string;
  reference: GpxFile;
  importedRoutes: ImportedRoute[];
  layerOffsetKm: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Timestamps are dropped: they say when someone was somewhere, and nothing
// here uses them.
function withoutTimes(file: GpxFile): GpxFile {
  return {
    ...file,
    segments: file.segments.map((seg) =>
      seg.map((p) => ({ lat: p.lat, lon: p.lon, elevationM: p.elevationM })),
    ),
  };
}

export function buildShareSnapshot(
  reference: GpxFile,
  importedRoutes: ImportedRoute[],
  layerOffsetKm: number,
  includeImports: boolean,
  now = new Date(),
): ShareSnapshot {
  const imports = includeImports ? importedRoutes : [];
  return {
    version: SHARE_SCHEMA_VERSION,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SHARE_TTL_DAYS * DAY_MS).toISOString(),
    reference: { ...withoutTimes(reference), visible: true },
    importedRoutes: imports,
    layerOffsetKm: imports.length > 0 ? layerOffsetKm : 0,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isDate = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

// Checks something read from the network or storage; null if it isn't a
// snapshot this version understands.
export function parseShareSnapshot(value: unknown): ShareSnapshot | null {
  if (!isObject(value) || value.version !== SHARE_SCHEMA_VERSION) return null;
  const { createdAt, expiresAt, reference, importedRoutes, layerOffsetKm } = value;
  if (!isDate(createdAt) || !isDate(expiresAt) || !isFile(reference)) return null;
  if (typeof layerOffsetKm !== "number" || !Number.isFinite(layerOffsetKm) || layerOffsetKm < 0) return null;
  // Unlike a saved workspace, damaged imports reject the whole snapshot: the
  // sender meant the comparison to travel with the route.
  const imports = importedRoutes === undefined ? [] : parseImportedRoutes(importedRoutes);
  if (Array.isArray(importedRoutes) && imports.length !== importedRoutes.length) return null;
  return { version: SHARE_SCHEMA_VERSION, createdAt, expiresAt, reference, importedRoutes: imports, layerOffsetKm };
}

export function isExpired(snapshot: Pick<ShareSnapshot, "expiresAt">, now = new Date()): boolean {
  return Date.parse(snapshot.expiresAt) <= now.getTime();
}

// Gives shared files and imports ids that mark them as opened from a link.
export function toWorkspaceIds(snapshot: ShareSnapshot): {
  file: GpxFile;
  importedRoutes: ImportedRoute[];
} {
  return {
    file: { ...snapshot.reference, id: `${SHARE_FILE_PREFIX}route` },
    importedRoutes: snapshot.importedRoutes.map((r, i) => ({ ...r, id: `${SHARE_FILE_PREFIX}import-${i + 1}` })),
  };
}
