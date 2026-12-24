import { addSharedLink, readSharedLinks, removeSharedLink, type SharedLink } from "./sharedLinks";
import { MAX_SHARE_COMPRESSED_BYTES, type ShareSnapshot } from "./snapshot";

export interface CreatedShare {
  id: string;
  url: string;
  expiresAt: string;
}

const TOKENS_KEY = "routelab:shareTokens";

async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

// Links made from this browser, which are the only ones it can stop.
export function listSharedLinks(): SharedLink[] {
  try {
    return readSharedLinks(localStorage);
  } catch {
    return [];
  }
}

export const shareUrl = (id: string) => `${window.location.origin}/s/${id}`;

export async function createShare(snapshot: ShareSnapshot): Promise<CreatedShare> {
  const body = await gzip(JSON.stringify(snapshot));
  if (body.size > MAX_SHARE_COMPRESSED_BYTES) {
    throw new Error("That route is too large to share. Try Reduce points on it first.");
  }
  let res: Response;
  try {
    res = await fetch("/api/share", { method: "POST", headers: { "Content-Type": "application/gzip" }, body });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    const message = (await res.json().catch(() => null))?.error;
    throw new Error(typeof message === "string" ? message : "Couldn't create the link. Try again in a moment.");
  }
  const { id, expiresAt, deleteToken } = (await res.json()) as CreatedShare & { deleteToken: string };
  try {
    addSharedLink(localStorage, {
      id,
      name: snapshot.reference.name,
      createdAt: snapshot.createdAt,
      expiresAt,
      token: deleteToken,
    });
  } catch {
    // Storage blocked: the link works, it just can't be listed or stopped later.
  }
  return { id, expiresAt, url: shareUrl(id) };
}

// Deletes a link made from this browser. A link the server no longer has
// counts as stopped.
export async function stopSharing(id: string): Promise<void> {
  const link = listSharedLinks().find((l) => l.id === id);
  if (!link) throw new Error("This link can only be removed from the browser that made it.");
  const res = await fetch(`/api/share/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${link.token}` } });
  if (!res.ok && res.status !== 404) throw new Error("Couldn't remove that link. Try again.");
  removeSharedLink(localStorage, id);
}
