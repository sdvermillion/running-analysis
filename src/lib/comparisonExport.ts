import { formatDistance, toUnit, type Unit } from "@/lib/format";
import {
  importedRouteEfdKm,
  importedRouteTotalKm,
  type ImportedRoute,
  type ImportedRouteSpan,
} from "@/lib/importedRoute";
import type { ReferenceRoute } from "@/lib/referenceRoute";

// What the comparison panel shows, as plain data for the exported image and
// CSV: for each import, its own distance, its effort as flat-ground distance,
// and how far along the reference route that effort lands.
export interface ComparisonRow {
  index: number;
  name: string;
  activityType: "run" | "walk";
  rawKm: number;
  // The import's own effort as flat-ground-equivalent distance.
  flatEquivalentKm: number;
  // Where its effort would start and end on the reference route.
  fromKm: number;
  toKm: number;
  mappedKm: number;
  // mapped / raw, in percent.
  efficiencyPct: number | null;
}

export interface Comparison {
  referenceName: string;
  referenceKm: number;
  rows: ComparisonRow[];
  total: Omit<ComparisonRow, "index" | "name" | "activityType" | "fromKm" | "toKm">;
}

export function efficiencyPct(mappedKm: number, rawKm: number): number | null {
  return rawKm > 0 ? Math.round((mappedKm / rawKm) * 100) : null;
}

export function buildComparison(
  reference: ReferenceRoute,
  routes: ImportedRoute[],
  spans: ImportedRouteSpan[],
): Comparison {
  const spanById = new Map(spans.map((s) => [s.id, s]));
  const rows = routes.map((route, index): ComparisonRow => {
    const span = spanById.get(route.id);
    const rawKm = importedRouteTotalKm(route);
    const fromKm = span?.startKm ?? 0;
    const toKm = span?.endKm ?? 0;
    return {
      index,
      name: route.name,
      activityType: route.activityType,
      rawKm,
      flatEquivalentKm: importedRouteEfdKm(route),
      fromKm,
      toKm,
      mappedKm: toKm - fromKm,
      efficiencyPct: efficiencyPct(toKm - fromKm, rawKm),
    };
  });
  const rawKm = rows.reduce((n, r) => n + r.rawKm, 0);
  const mappedKm = spans.length > 0 ? spans[spans.length - 1].endKm - spans[0].startKm : 0;
  return {
    referenceName: reference.name,
    referenceKm: reference.totalKm,
    rows,
    total: {
      rawKm,
      flatEquivalentKm: rows.reduce((n, r) => n + r.flatEquivalentKm, 0),
      mappedKm,
      efficiencyPct: efficiencyPct(mappedKm, rawKm),
    },
  };
}

// A spreadsheet treats a cell that starts with one of these as a formula, and
// the names come from files the user opened, so they are not to be trusted.
function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function comparisonCsv(c: Comparison, unit: Unit): string {
  const num = (km: number) => toUnit(km, unit).toFixed(2);
  const lines: string[][] = [
    ["RouteLab by Adventurizer"],
    ["Reference route", c.referenceName],
    [`Reference distance (${unit})`, num(c.referenceKm)],
    [],
    [
      "#",
      "Import",
      "Activity",
      `Distance (${unit})`,
      `Flat-equivalent effort (${unit})`,
      `Starts at (${unit})`,
      `Ends at (${unit})`,
      `Distance on route (${unit})`,
      "Efficiency (%)",
    ],
    ...c.rows.map((r) => [
      String(r.index + 1),
      r.name,
      r.activityType,
      num(r.rawKm),
      num(r.flatEquivalentKm),
      num(r.fromKm),
      num(r.toKm),
      num(r.mappedKm),
      r.efficiencyPct === null ? "" : String(r.efficiencyPct),
    ]),
    [
      "",
      "Total",
      "",
      num(c.total.rawKm),
      num(c.total.flatEquivalentKm),
      "",
      "",
      num(c.total.mappedKm),
      c.total.efficiencyPct === null ? "" : String(c.total.efficiencyPct),
    ],
  ];
  // CRLF, and a byte-order mark so a spreadsheet reads the names as UTF-8.
  return "\uFEFF" + lines.map((cells) => cells.map(csvText).join(",")).join("\r\n") + "\r\n";
}

// A file name for the export, such as "Socotra Traverse comparison.csv".
export function comparisonFileName(c: Comparison, ext: "csv" | "png"): string {
  const base = c.referenceName.replace(/[\\/:*?"<>|]+/g, "_").trim() || "route";
  return `${base} comparison.${ext}`;
}

// One line for a screen reader or a caption: "3 imports: 42.0 km of effort covers 38.2 km of the route".
export function comparisonSummary(c: Comparison, unit: Unit): string {
  const n = c.rows.length;
  return `${n} import${n === 1 ? "" : "s"}: ${formatDistance(c.total.rawKm, unit)} covers ${formatDistance(c.total.mappedKm, unit)} of the route`;
}
