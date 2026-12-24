import { put } from "@vercel/blob";
import {
  hashToken,
  newDeleteToken,
  newShareId,
  rateLimited,
  readSnapshotUpload,
  sharePath,
  type StoredShare,
} from "@/lib/share/server";
import { MAX_SHARE_COMPRESSED_BYTES, SHARE_TTL_DAYS, buildShareSnapshot } from "@/lib/share/snapshot";

// Makes a share link. The body is a gzipped ShareSnapshot. The stored copy is
// private, unlisted, and deleted by Blob itself after SHARE_TTL_DAYS.
export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (rateLimited(client)) {
    return Response.json({ error: "Too many links made recently. Try again later." }, { status: 429 });
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_SHARE_COMPRESSED_BYTES) {
    return Response.json({ error: "That route is too large to share." }, { status: 413 });
  }
  const upload = await readSnapshotUpload(request, MAX_SHARE_COMPRESSED_BYTES);
  if (!upload) return Response.json({ error: "That isn't a route RouteLab can share." }, { status: 400 });

  // The server sets the dates: a client can't ask for a link that never expires.
  const snapshot = buildShareSnapshot(upload.reference, upload.importedRoutes, upload.layerOffsetKm, true);
  const id = newShareId();
  const deleteToken = newDeleteToken();
  const stored: StoredShare = { snapshot, deleteTokenHash: hashToken(deleteToken) };
  try {
    await put(sharePath(id), JSON.stringify(stored), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      ttlDays: SHARE_TTL_DAYS,
    });
  } catch {
    return Response.json({ error: "Couldn't store that link. Try again in a moment." }, { status: 502 });
  }
  return Response.json({ id, expiresAt: snapshot.expiresAt, deleteToken }, { status: 201 });
}
