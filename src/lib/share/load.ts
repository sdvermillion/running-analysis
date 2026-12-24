import { del, get } from "@vercel/blob";
import { SHARE_ID_PATTERN, parseStoredShare, readCapped, sharePath, type StoredShare } from "./server";
import { MAX_SHARE_JSON_BYTES, isExpired } from "./snapshot";

export type ShareLookup =
  | { status: "ok"; share: StoredShare }
  | { status: "missing" }
  | { status: "expired" };

// Reads a share by id. Expiry is checked here as well as by Blob's own
// deletion, so an expired link stops working at once.
export async function loadShare(id: string): Promise<ShareLookup> {
  if (!SHARE_ID_PATTERN.test(id)) return { status: "missing" };
  const result = await get(sharePath(id), { access: "private", useCache: false });
  if (!result || !result.stream) return { status: "missing" };
  const bytes = await readCapped(result.stream, MAX_SHARE_JSON_BYTES);
  if (!bytes) return { status: "missing" };
  let share: StoredShare | null = null;
  try {
    share = parseStoredShare(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    share = null;
  }
  if (!share) return { status: "missing" };
  if (isExpired(share.snapshot)) {
    await del(sharePath(id)).catch(() => {});
    return { status: "expired" };
  }
  return { status: "ok", share };
}

export async function deleteShare(id: string): Promise<void> {
  await del(sharePath(id));
}
