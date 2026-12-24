import type { GpxFile } from "@/lib/doc/types";
import type { GpxPoint } from "./parseGpx";

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Child order follows the GPX 1.1 schema: ele, time, then (waypoints) name,
// desc, sym. Strict readers reject them out of order.
function pointXml(
  tag: string,
  p: { lat: number; lon: number; elevationM: number | null; time?: string },
  tail = "",
): string {
  const ele = p.elevationM === null ? "" : `<ele>${p.elevationM}</ele>`;
  const time = p.time ? `<time>${escapeXml(p.time)}</time>` : "";
  return `<${tag} lat="${p.lat}" lon="${p.lon}">${ele}${time}${tail}</${tag}>`;
}

export function serializeGpx(file: GpxFile): string {
  const wpts = file.waypoints.map((w) =>
    pointXml(
      "wpt",
      w,
      `${w.name ? `<name>${escapeXml(w.name)}</name>` : ""}${w.desc ? `<desc>${escapeXml(w.desc)}</desc>` : ""}${w.sym ? `<sym>${escapeXml(w.sym)}</sym>` : ""}`,
    ),
  );
  const seg = (pts: GpxPoint[]) =>
    `    <trkseg>\n${pts.map((p) => `      ${pointXml("trkpt", p)}`).join("\n")}\n    </trkseg>`;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<gpx version="1.1" creator="RouteLab" xmlns="http://www.topografix.com/GPX/1/1">`,
    ...wpts.map((w) => `  ${w}`),
    `  <trk>`,
    `    <name>${escapeXml(file.name)}</name>`,
    ...file.segments.map(seg),
    `  </trk>`,
    `</gpx>`,
    ``,
  ].join("\n");
}

// Triggers a browser download of the file as <name>.gpx.
export function downloadGpx(file: GpxFile) {
  const blob = new Blob([serializeGpx(file)], { type: "application/gpx+xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${file.name.replace(/[\\/:*?"<>|]+/g, "_") || "route"}.gpx`;
  a.click();
  URL.revokeObjectURL(url);
}
