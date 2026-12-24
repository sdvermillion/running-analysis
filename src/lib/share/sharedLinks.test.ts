import { describe, expect, it } from "vitest";
import { SHARED_LINKS_KEY, addSharedLink, readSharedLinks, removeSharedLink, type SharedLink } from "./sharedLinks";

const memory = (initial?: string) => {
  let value: string | null = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_k: string, v: string) => {
      value = v;
    },
  };
};
const now = new Date("2026-12-24T00:00:00Z");
const link = (id: string, createdAt: string, expiresAt = "2027-03-24T00:00:00Z"): SharedLink => ({
  id,
  name: id,
  createdAt,
  expiresAt,
  token: `t-${id}`,
});

describe("shared links", () => {
  it("lists newest first and keeps the token", () => {
    const s = memory();
    addSharedLink(s, link("a", "2026-12-01T00:00:00Z"), now);
    addSharedLink(s, link("b", "2026-12-10T00:00:00Z"), now);
    const links = readSharedLinks(s, now);
    expect(links.map((l) => l.id)).toEqual(["b", "a"]);
    expect(links[0].token).toBe("t-b");
  });

  it("drops expired links", () => {
    const s = memory();
    addSharedLink(s, link("old", "2026-01-01T00:00:00Z", "2026-12-23T00:00:00Z"), now);
    addSharedLink(s, link("new", "2026-12-20T00:00:00Z"), now);
    expect(readSharedLinks(s, now).map((l) => l.id)).toEqual(["new"]);
  });

  it("removes one link and replaces a repeated id", () => {
    const s = memory();
    addSharedLink(s, link("a", "2026-12-01T00:00:00Z"), now);
    addSharedLink(s, link("a", "2026-12-02T00:00:00Z"), now);
    addSharedLink(s, link("b", "2026-12-03T00:00:00Z"), now);
    removeSharedLink(s, "b", now);
    expect(readSharedLinks(s, now).map((l) => l.id)).toEqual(["a"]);
  });

  it("reads damaged storage as empty", () => {
    expect(readSharedLinks(memory("{nope"), now)).toEqual([]);
    expect(readSharedLinks(memory('{"a":1}'), now)).toEqual([]);
    expect(readSharedLinks(memory(JSON.stringify([{ id: 1 }, link("ok", "2026-12-01T00:00:00Z")])), now).map((l) => l.id)).toEqual(["ok"]);
    expect(SHARED_LINKS_KEY).toBeTruthy();
  });
});
