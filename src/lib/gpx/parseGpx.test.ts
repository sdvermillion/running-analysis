// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseGpx, GpxParseError } from "./parseGpx";

function gpx(trkpts: string): string {
  return `<?xml version="1.0"?>
<gpx version="1.1"><trk><trkseg>${trkpts}</trkseg></trk></gpx>`;
}

describe("parseGpx", () => {
  it("parses lat/lon/ele on every point", () => {
    const points = parseGpx(
      gpx(`
      <trkpt lat="38.0" lon="71.0"><ele>2000</ele></trkpt>
      <trkpt lat="38.01" lon="71.01"><ele>2050</ele></trkpt>
    `),
    );
    expect(points).toEqual([
      { lat: 38.0, lon: 71.0, elevationM: 2000 },
      { lat: 38.01, lon: 71.01, elevationM: 2050 },
    ]);
  });

  it("parses a timed-activity export and ignores <time>", () => {
    const points = parseGpx(
      gpx(`
      <trkpt lat="38.0" lon="71.0"><ele>2000</ele><time>2026-06-01T08:00:00Z</time></trkpt>
      <trkpt lat="38.01" lon="71.01"><ele>2050</ele><time>2026-06-01T08:01:00Z</time></trkpt>
    `),
    );
    expect(points).toHaveLength(2);
    expect(points[0]).toEqual({ lat: 38.0, lon: 71.0, elevationM: 2000 });
  });

  it("returns null elevation when no <ele> tags are present at all", () => {
    const points = parseGpx(
      gpx(`
      <trkpt lat="38.0" lon="71.0"></trkpt>
      <trkpt lat="38.01" lon="71.01"></trkpt>
    `),
    );
    expect(points.every((p) => p.elevationM === null)).toBe(true);
  });

  it("throws GpxParseError when there's no track at all", () => {
    expect(() => parseGpx(`<?xml version="1.0"?><gpx version="1.1"></gpx>`)).toThrow(GpxParseError);
  });

  it("throws GpxParseError with fewer than two points", () => {
    expect(() => parseGpx(gpx(`<trkpt lat="38.0" lon="71.0"><ele>2000</ele></trkpt>`))).toThrow(GpxParseError);
  });
});
