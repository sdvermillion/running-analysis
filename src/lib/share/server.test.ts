// @vitest-environment node
import { describe, expect, it } from "vitest";
import { gzipSync } from "node:zlib";
import type { GpxFile } from "@/lib/doc/types";
import { SHARE_ID_PATTERN, hashToken, newDeleteToken, newShareId, rateLimited, readSnapshotUpload, tokenMatches } from "./server";
import { buildShareSnapshot } from "./snapshot";

const file: GpxFile = {
  id: "a",
  name: "Loop",
  color: "#e03910",
  visible: true,
  segments: [[{ lat: 1, lon: 2, elevationM: 3 }]],
  waypoints: [],
};
const upload = (body: Uint8Array | string) =>
  new Request("http://x/api/share", { method: "POST", body: typeof body === "string" ? body : new Uint8Array(body) });

describe("ids and tokens", () => {
  it("makes unguessable ids that match the pattern", () => {
    const ids = new Set(Array.from({ length: 50 }, newShareId));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(SHARE_ID_PATTERN);
  });

  it("checks a delete token against its hash", () => {
    const token = newDeleteToken();
    expect(tokenMatches(token, hashToken(token))).toBe(true);
    expect(tokenMatches("other", hashToken(token))).toBe(false);
  });
});

describe("readSnapshotUpload", () => {
  const snapshot = buildShareSnapshot(file, [], 0, false);

  it("accepts a gzipped snapshot", async () => {
    const got = await readSnapshotUpload(upload(gzipSync(JSON.stringify(snapshot))), 1_000_000);
    expect(got?.reference.name).toBe("Loop");
  });

  it("rejects bodies that are not gzip, not a snapshot, or too big", async () => {
    expect(await readSnapshotUpload(upload("plain text"), 1_000_000)).toBeNull();
    expect(await readSnapshotUpload(upload(gzipSync(JSON.stringify({ hi: 1 }))), 1_000_000)).toBeNull();
    expect(await readSnapshotUpload(upload(gzipSync(JSON.stringify(snapshot))), 10)).toBeNull();
  });
});

describe("rateLimited", () => {
  it("allows a limit's worth per window, then refuses", () => {
    const results = Array.from({ length: 4 }, () => rateLimited("t", 3, 1000, 5000));
    expect(results).toEqual([false, false, false, true]);
    expect(rateLimited("t", 3, 1000, 9000)).toBe(false);
  });
});
