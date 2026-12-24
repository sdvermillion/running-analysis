// Server-only: uses node:crypto and is imported by route handlers alone.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { MAX_SHARE_JSON_BYTES, parseShareSnapshot, type ShareSnapshot } from "./snapshot";

// 16 random bytes: the link itself is the access control.
export const SHARE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const newShareId = () => randomBytes(16).toString("base64url");
export const newDeleteToken = () => randomBytes(24).toString("base64url");
export const sharePath = (id: string) => `shares/${id}.json`;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function tokenMatches(token: string, storedHash: string): boolean {
  const a = Buffer.from(hashToken(token));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

// What is stored: the snapshot plus the hash of the creator's delete token
// (never sent to viewers).
export interface StoredShare {
  snapshot: ShareSnapshot;
  deleteTokenHash: string;
}

// Reads a stream, giving up once it passes `maxBytes`.
export async function readCapped(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

// Gunzips an upload and checks it is a snapshot. Null for anything else,
// including a body that is too big once unpacked.
export async function readSnapshotUpload(request: Request, maxCompressed: number): Promise<ShareSnapshot | null> {
  if (!request.body) return null;
  const packed = await readCapped(request.body, maxCompressed);
  if (!packed) return null;
  try {
    const unpacked = new Blob([new Uint8Array(packed)]).stream().pipeThrough(new DecompressionStream("gzip"));
    const bytes = await readCapped(unpacked, MAX_SHARE_JSON_BYTES);
    if (!bytes) return null;
    return parseShareSnapshot(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

export function parseStoredShare(value: unknown): StoredShare | null {
  if (typeof value !== "object" || value === null) return null;
  const { snapshot, deleteTokenHash } = value as Record<string, unknown>;
  const parsed = parseShareSnapshot(snapshot);
  return parsed && typeof deleteTokenHash === "string" ? { snapshot: parsed, deleteTokenHash } : null;
}

// A small per-instance limit on new shares per client. It slows casual abuse
// only; the size caps and blob expiry are what bound storage.
const hits = new Map<string, number[]>();
export function rateLimited(key: string, limit = 20, windowMs = 60 * 60 * 1000, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > limit;
}
