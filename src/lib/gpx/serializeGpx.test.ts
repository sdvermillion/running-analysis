// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { GpxFile } from "@/lib/doc/types";
import { parseGpxDocument } from "./gpxDocument";
import { GpxParseError } from "./parseGpx";
import { serializeGpx } from "./serializeGpx";

const file: GpxFile = {
  id: "1",
  name: "Hill & <dale>",
  color: "#000",
  visible: true,
  segments: [
    [
      { lat: 38, lon: 71, elevationM: 2000, time: "2026-06-01T08:00:00Z" },
      { lat: 38.01, lon: 71.01, elevationM: null },
    ],
    [{ lat: 39, lon: 72, elevationM: 10.5 }],
  ],
  waypoints: [{ lat: 38.005, lon: 71.005, elevationM: 2025, name: "Cafe & bar", desc: "Open <9am" }],
};

describe("serializeGpx / parseGpxDocument", () => {
  it("round-trips segments, waypoints and timestamps", () => {
    const doc = parseGpxDocument(serializeGpx(file));
    expect(doc.segments).toEqual(file.segments);
    expect(doc.waypoints).toEqual(file.waypoints);
  });

  it("reads <rte> as a segment", () => {
    const doc = parseGpxDocument(
      `<gpx version="1.1"><rte><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2.1"/></rte></gpx>`,
    );
    expect(doc.segments).toHaveLength(1);
    expect(doc.segments[0]).toHaveLength(2);
  });

  it("rejects files without enough points", () => {
    expect(() => parseGpxDocument(`<gpx version="1.1"><wpt lat="1" lon="2"/></gpx>`)).toThrow(GpxParseError);
    expect(() => parseGpxDocument("not xml <")).toThrow(GpxParseError);
  });
});
