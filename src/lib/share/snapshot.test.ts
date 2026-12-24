import { describe, expect, it } from "vitest";
import type { GpxFile } from "@/lib/doc/types";
import type { ImportedRoute } from "@/lib/importedRoute";
import {
  SHARE_TTL_DAYS,
  buildShareSnapshot,
  isExpired,
  parseShareSnapshot,
  toWorkspaceIds,
} from "./snapshot";

const file: GpxFile = {
  id: "abc",
  name: "Loop",
  color: "#e03910",
  visible: false,
  segments: [[{ lat: 1, lon: 2, elevationM: 3, time: "2026-01-01T00:00:00Z" }, { lat: 1.1, lon: 2.1, elevationM: null }]],
  waypoints: [],
};
const imp: ImportedRoute = {
  id: "i1",
  name: "Run",
  source: "gpx",
  activityType: "run",
  hasElevation: true,
  profile: [
    { km: 0, gradientPercent: 0, elevationM: 10 },
    { km: 1, gradientPercent: 2, elevationM: 12 },
  ],
};
const now = new Date("2026-12-24T00:00:00Z");

describe("buildShareSnapshot", () => {
  it("strips timestamps and sets the expiry", () => {
    const s = buildShareSnapshot(file, [imp], 1.5, true, now);
    expect(JSON.stringify(s)).not.toContain("2026-01-01");
    expect(s.reference.visible).toBe(true);
    expect(Date.parse(s.expiresAt) - now.getTime()).toBe(SHARE_TTL_DAYS * 86_400_000);
    expect(s.importedRoutes).toEqual([imp]);
    expect(s.layerOffsetKm).toBe(1.5);
  });

  it("leaves imports and the offset out when not included", () => {
    const s = buildShareSnapshot(file, [imp], 1.5, false, now);
    expect(s.importedRoutes).toEqual([]);
    expect(s.layerOffsetKm).toBe(0);
  });
});

describe("parseShareSnapshot", () => {
  it("round-trips through JSON", () => {
    const s = buildShareSnapshot(file, [imp], 2, true, now);
    expect(parseShareSnapshot(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it("rejects wrong versions, bad files, damaged imports and bad offsets", () => {
    const s = buildShareSnapshot(file, [imp], 2, true, now);
    expect(parseShareSnapshot({ ...s, version: 2 })).toBeNull();
    expect(parseShareSnapshot({ ...s, reference: { ...s.reference, segments: "x" } })).toBeNull();
    expect(parseShareSnapshot({ ...s, importedRoutes: [{ id: "x" }] })).toBeNull();
    expect(parseShareSnapshot({ ...s, layerOffsetKm: -1 })).toBeNull();
    expect(parseShareSnapshot({ ...s, expiresAt: "nope" })).toBeNull();
    expect(parseShareSnapshot(null)).toBeNull();
  });
});

describe("isExpired", () => {
  it("is true from the expiry on", () => {
    const s = buildShareSnapshot(file, [], 0, false, now);
    expect(isExpired(s, new Date(now.getTime() + 89 * 86_400_000))).toBe(false);
    expect(isExpired(s, new Date(now.getTime() + 90 * 86_400_000))).toBe(true);
  });
});

describe("toWorkspaceIds", () => {
  it("prefixes ids so a later share can replace them", () => {
    const { file: f, importedRoutes } = toWorkspaceIds(buildShareSnapshot(file, [imp, { ...imp, id: "i2" }], 0, true, now));
    expect(f.id).toBe("share:route");
    expect(importedRoutes.map((r) => r.id)).toEqual(["share:import-1", "share:import-2"]);
  });
});
