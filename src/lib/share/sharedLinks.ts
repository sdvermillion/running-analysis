// The links this browser has made, kept in localStorage so they can be found
// again and stopped. The delete token is what proves a link is yours, so it
// never leaves this browser except to ask the server to delete that one link.
export interface SharedLink {
  id: string;
  name: string;
  createdAt: string;
  expiresAt: string;
  token: string;
}

export const SHARED_LINKS_KEY = "routelab:sharedLinks";

type Store = Pick<Storage, "getItem" | "setItem">;

const isLink = (v: unknown): v is SharedLink =>
  typeof v === "object" &&
  v !== null &&
  ["id", "name", "createdAt", "expiresAt", "token"].every((k) => typeof (v as Record<string, unknown>)[k] === "string");

// Newest first. Links past their expiry are already gone from the server, so
// they are dropped here too. Damaged storage reads as empty.
export function readSharedLinks(store: Store, now = new Date()): SharedLink[] {
  let raw: unknown;
  try {
    raw = JSON.parse(store.getItem(SHARED_LINKS_KEY) ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isLink)
    .filter((l) => Date.parse(l.expiresAt) > now.getTime())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function write(store: Store, links: SharedLink[]) {
  try {
    store.setItem(SHARED_LINKS_KEY, JSON.stringify(links));
  } catch {
    // Storage blocked or full: the link still works, it just can't be listed.
  }
}

export function addSharedLink(store: Store, link: SharedLink, now = new Date()) {
  write(store, [link, ...readSharedLinks(store, now).filter((l) => l.id !== link.id)]);
}

export function removeSharedLink(store: Store, id: string, now = new Date()) {
  write(store, readSharedLinks(store, now).filter((l) => l.id !== id));
}
