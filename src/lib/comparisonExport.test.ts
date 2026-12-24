import { describe, expect, it } from "vitest";
import { buildComparison, comparisonCsv, comparisonFileName, comparisonSummary } from "./comparisonExport";
import { importedSequenceSpans, type ImportedRoute } from "./importedRoute";
import type { RouteGradientPoint } from "./routeProfile";
import { makeReferenceRoute, rollingProfile } from "./testRoutes";

const profile = (km: number, grade: number): RouteGradientPoint[] => [
  { km: 0, gradientPercent: 0, elevationM: 0 },
  { km, gradientPercent: grade, elevationM: (km * 1000 * grade) / 100 },
];
const route = (id: string, name: string, km: number, grade: number, activityType: "run" | "walk" = "run"): ImportedRoute => ({
  id,
  name,
  source: "gpx",
  activityType,
  profile: profile(km, grade),
  hasElevation: true,
});

const reference = makeReferenceRoute(rollingProfile());
const routes = [route("a", "Long run", 10, 0), route("b", "Hill repeats", 5, 12, "walk")];
const spans = importedSequenceSpans(reference, routes, 0);

describe("buildComparison", () => {
  const c = buildComparison(reference, routes, spans);

  it("has a row per import, in order, with its own distance and where it lands", () => {
    expect(c.rows.map((r) => r.name)).toEqual(["Long run", "Hill repeats"]);
    expect(c.rows.map((r) => r.index)).toEqual([0, 1]);
    expect(c.rows[0].rawKm).toBe(10);
    expect(c.rows[0].fromKm).toBe(spans[0].startKm);
    expect(c.rows[0].toKm).toBe(spans[0].endKm);
    expect(c.rows[0].mappedKm).toBeCloseTo(spans[0].endKm - spans[0].startKm, 9);
    expect(c.rows[1].fromKm).toBeCloseTo(c.rows[0].toKm, 9);
  });

  it("gives flat-equivalent effort: about the distance on the flat, more on a climb", () => {
    expect(c.rows[0].flatEquivalentKm).toBeCloseTo(10, 4);
    expect(c.rows[1].flatEquivalentKm).toBeGreaterThan(5);
  });

  it("totals the imports and spans the first start to the last end", () => {
    expect(c.total.rawKm).toBe(15);
    expect(c.total.mappedKm).toBeCloseTo(spans[1].endKm - spans[0].startKm, 9);
    expect(c.total.flatEquivalentKm).toBeCloseTo(c.rows[0].flatEquivalentKm + c.rows[1].flatEquivalentKm, 9);
    expect(c.total.efficiencyPct).toBe(Math.round((c.total.mappedKm / 15) * 100));
  });

  it("names the reference route and its length", () => {
    expect(c.referenceName).toBe(reference.name);
    expect(c.referenceKm).toBe(reference.totalKm);
  });

  it("is empty-safe: no imports, no efficiency", () => {
    const empty = buildComparison(reference, [], []);
    expect(empty.rows).toEqual([]);
    expect(empty.total).toMatchObject({ rawKm: 0, mappedKm: 0, efficiencyPct: null });
  });
});

describe("comparisonCsv", () => {
  const c = buildComparison(reference, routes, spans);
  const lines = comparisonCsv(c, "km").replace(/^\uFEFF/, "").trimEnd().split("\r\n");

  it("starts with the brand and the reference route, then a header, one row per import and a total", () => {
    expect(lines[0]).toBe("RouteLab by Adventurizer");
    expect(lines[1]).toBe(`Reference route,${reference.name}`);
    expect(lines[2]).toBe(`Reference distance (km),${reference.totalKm.toFixed(2)}`);
    expect(lines[4]).toBe(
      "#,Import,Activity,Distance (km),Flat-equivalent effort (km),Starts at (km),Ends at (km),Distance on route (km),Efficiency (%)",
    );
    expect(lines).toHaveLength(8);
    expect(lines[5].split(",").slice(0, 4)).toEqual(["1", "Long run", "run", "10.00"]);
    expect(lines[6].split(",").slice(0, 3)).toEqual(["2", "Hill repeats", "walk"]);
    expect(lines[7].split(",").slice(0, 4)).toEqual(["", "Total", "", "15.00"]);
  });

  it("converts to miles and says so in the headers", () => {
    const mi = comparisonCsv(c, "mi");
    expect(mi).toContain("Distance (mi)");
    expect(mi.split("\r\n")[5].split(",")[3]).toBe((10 / 1.609344).toFixed(2));
  });

  it("starts with a byte-order mark and uses CRLF", () => {
    const text = comparisonCsv(c, "km");
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(text.endsWith("\r\n")).toBe(true);
  });

  it("quotes names with commas and quotes", () => {
    const odd = buildComparison(reference, [route("a", 'Up, "up" and away', 4, 0)], importedSequenceSpans(reference, [route("a", "x", 4, 0)], 0));
    expect(comparisonCsv(odd, "km")).toContain('"Up, ""up"" and away"');
  });

  it("stops a name from being read as a spreadsheet formula", () => {
    const evil = buildComparison(reference, [route("a", "=HYPERLINK(\"http://x\")", 4, 0)], importedSequenceSpans(reference, [route("a", "x", 4, 0)], 0));
    const row = comparisonCsv(evil, "km").split("\r\n")[5];
    expect(row).toContain("'=HYPERLINK");
    expect(row).not.toMatch(/,=HYPERLINK/);
  });
});

describe("file name and summary", () => {
  const c = buildComparison(reference, routes, spans);
  it("builds a safe file name", () => {
    expect(comparisonFileName({ ...c, referenceName: 'Pamir: "Traverse"/1' }, "png")).toBe("Pamir_ _Traverse_1 comparison.png");
    expect(comparisonFileName({ ...c, referenceName: "  " }, "csv")).toBe("route comparison.csv");
  });
  it("summarizes in a line", () => {
    expect(comparisonSummary(c, "km")).toMatch(/^2 imports: 15\.0 km covers [\d.]+ km of the route$/);
    expect(comparisonSummary({ ...c, rows: [c.rows[0]] }, "km")).toContain("1 import:");
  });
});
