import { kmToMi, miToKm } from "@/lib/geo";

// Client-safe display formatting (no server-only imports), shared by server
// and client components.

export type Unit = "km" | "mi";

export function toUnit(km: number, unit: Unit): number {
  return unit === "mi" ? kmToMi(km) : km;
}

// Inverse of toUnit: a distance typed in `unit`, back to km.
export function fromUnit(value: number, unit: Unit): number {
  return unit === "mi" ? miToKm(value) : value;
}

const FEET_PER_METER = 3.28084;

// Elevation paired with the distance unit, the way people read it: metric
// with km, feet with miles. "3,420 m" / "11,220 ft"
export function formatElevation(meters: number, unit: Unit, { signed = false } = {}): string {
  const value = Math.round(unit === "mi" ? meters * FEET_PER_METER : meters);
  const sign = signed && value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toLocaleString("en-US")} ${unit === "mi" ? "ft" : "m"}`;
}

// "42.3 km" / "26.3 mi"
export function formatDistance(km: number, unit: Unit, digits = 1): string {
  return `${toUnit(km, unit).toFixed(digits)} ${unit}`;
}

// "Nov 24" from "2026-11-24" (a calendar date — formatted in UTC so the
// server's timezone can't shift it).
export function formatShortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

// "Tue, Nov 3"
export function formatDayDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
