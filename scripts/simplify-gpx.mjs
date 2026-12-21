// Thins a dense GPX track for shipping as a preset: 3D Douglas-Peucker
// (horizontal metres + elevation), drops <time> and waypoints, keeps the track name.
// Usage: node scripts/simplify-gpx.mjs <in.gpx> <out.gpx> [toleranceM=6] [name]
import { readFileSync, writeFileSync } from "node:fs";

const [, , input, output, tolArg, nameArg] = process.argv;
const tol = Number(tolArg ?? 6);
const xml = readFileSync(input, "utf8");

const pts = [];
for (const m of xml.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)">([\s\S]*?)<\/trkpt>/g)) {
  const ele = /<ele>([^<]+)<\/ele>/.exec(m[3]);
  pts.push({ lat: +m[1], lon: +m[2], ele: ele ? +ele[1] : null });
}
const latRef = pts[0].lat * (Math.PI / 180);
const mPerDegLat = 111320;
const mPerDegLon = 111320 * Math.cos(latRef);
const P = pts.map((p) => [p.lon * mPerDegLon, p.lat * mPerDegLat, p.ele ?? 0]);

function dist3(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2));
  return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
}

const keep = new Uint8Array(P.length);
keep[0] = keep[P.length - 1] = 1;
const stack = [[0, P.length - 1]];
while (stack.length) {
  const [s, e] = stack.pop();
  let max = 0, idx = -1;
  for (let i = s + 1; i < e; i++) {
    const d = dist3(P[i], P[s], P[e]);
    if (d > max) { max = d; idx = i; }
  }
  if (max > tol) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
}

const name = nameArg ?? /<name>([^<]*)<\/name>/.exec(xml)?.[1] ?? "Route";
const out = [`<?xml version="1.0" encoding="UTF-8"?>`, `<gpx version="1.1" creator="RouteLab" xmlns="http://www.topografix.com/GPX/1/1">`, `  <trk>`, `    <name>${name}</name>`, `    <trkseg>`];
let n = 0;
pts.forEach((p, i) => {
  if (!keep[i]) return;
  n++;
  const ele = p.ele == null ? "" : `<ele>${Math.round(p.ele * 10) / 10}</ele>`;
  out.push(`      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${ele}</trkpt>`);
});
out.push(`    </trkseg>`, `  </trk>`, `</gpx>`, ``);
writeFileSync(output, out.join("\n"));
console.log(`${pts.length} -> ${n} points, ${(out.join("\n").length / 1024).toFixed(0)} KB`);
