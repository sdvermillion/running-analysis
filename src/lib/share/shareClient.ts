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

// The delete token is only ever kept in this browser, so "Stop sharing" is
// available to whoever made the link and nobody else.
function readTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function rememberToken(id: string, token: string) {
  try {
    localStorage.setItem(TOKENS_KEY, JSON.stringify({ ...readTokens(), [id]: token }));
  } catch {
    // Storage blocked: the link still works, it just can't be revoked from here.
  }
}

export function canStopSharing(id: string): boolean {
  return id in readTokens();
}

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
  rememberToken(id, deleteToken);
  return { id, expiresAt, url: `${window.location.origin}/s/${id}` };
}

export async function stopSharing(id: string): Promise<void> {
  const token = readTokens()[id];
  if (!token) throw new Error("This link can only be removed from the browser that made it.");
  const res = await fetch(`/api/share/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok && res.status !== 404) throw new Error("Couldn't remove that link. Try again.");
  const rest = readTokens();
  delete rest[id];
  try {
    localStorage.setItem(TOKENS_KEY, JSON.stringify(rest));
  } catch {
    // Nothing to do.
  }
}
