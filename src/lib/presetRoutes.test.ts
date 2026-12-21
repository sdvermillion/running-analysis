// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReferenceRoute } from "./referenceRoute";
import { parseGpxDocument } from "./gpx/gpxDocument";
import { PRESET_ROUTES } from "./presetRoutes";

describe("preset routes", () => {
  it.each(PRESET_ROUTES)("$name parses into a reference route", (preset) => {
    const text = readFileSync(`public${preset.url}`, "utf8");
    const doc = parseGpxDocument(text);
    const points = doc.segments.flat();
    expect(points.length).toBeGreaterThan(1000);
    expect(points.every((p) => p.elevationM !== null)).toBe(true);
    expect(buildReferenceRoute(preset.name, points)).toBeTruthy();
  });
});
