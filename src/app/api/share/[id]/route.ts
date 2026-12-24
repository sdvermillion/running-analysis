import type { NextRequest } from "next/server";
import { deleteShare, loadShare } from "@/lib/share/load";
import { tokenMatches } from "@/lib/share/server";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/share/[id]">) {
  const { id } = await ctx.params;
  const found = await loadShare(id);
  if (found.status === "missing") return Response.json({ error: "Not found" }, { status: 404, headers: NO_STORE });
  if (found.status === "expired") return Response.json({ error: "Expired" }, { status: 410, headers: NO_STORE });
  return Response.json(found.share.snapshot, { headers: NO_STORE });
}

// Stop sharing: only with the token the creator's browser was given.
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/share/[id]">) {
  const { id } = await ctx.params;
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const found = await loadShare(id);
  if (found.status !== "ok") return new Response(null, { status: 404, headers: NO_STORE });
  if (!token || !tokenMatches(token, found.share.deleteTokenHash)) {
    return new Response(null, { status: 403, headers: NO_STORE });
  }
  await deleteShare(id);
  return new Response(null, { status: 204, headers: NO_STORE });
}
