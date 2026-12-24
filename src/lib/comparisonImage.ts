import { CLIP_PALETTE } from "@/lib/clipPalette";
import type { Comparison } from "@/lib/comparisonExport";
import { formatDistance, toUnit, type Unit } from "@/lib/format";
import type { ImportedRouteSpan } from "@/lib/importedRoute";
import type { ReferenceRoute } from "@/lib/referenceRoute";

// Draws the comparison as a share card (PNG), browser only. Everything is
// drawn here rather than screenshotted from the page, so it looks the same
// whatever the window size or theme: the light palette on white, the same
// Barlow faces, and the same clip colours as the app.

const W = 1200;
const PAD = 56;
const SCALE = 2;
const INK = "#1f2022";
const MUTED = "#5b5f64";
const RULE = "#dcd8d1";
const BRAND = "#c5330c";
const GROUND = "#ffffff";
const SITE = "adventurizer.co";
const LOGO_URL = "/img/adventurizer_logo.svg";
const LOGO_HEIGHT = 46;

// The Adventurizer logo, or null if it can't be loaded (the card then falls
// back to the name in text rather than failing to save).
async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = LOGO_URL;
    await img.decode();
    return img.naturalWidth > 0 ? img : null;
  } catch {
    return null;
  }
}

// The app's font stacks as the page resolved them (next/font gives its fonts
// generated family names, held in these CSS variables).
function fontStacks(): { display: string; body: string } {
  const root = getComputedStyle(document.documentElement);
  const display = root.getPropertyValue("--font-display").trim();
  const body = root.getPropertyValue("--font-sans").trim();
  return {
    display: display ? `${display}, sans-serif` : "'Arial Narrow', sans-serif",
    body: body ? `${body}, sans-serif` : "sans-serif",
  };
}

function setSpacing(ctx: CanvasRenderingContext2D, px: number) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`;
}

// `text` cut with an ellipsis to fit `maxWidth` in the current font.
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) end--;
  return `${text.slice(0, end)}…`;
}

export async function renderComparisonPng(
  comparison: Comparison,
  reference: ReferenceRoute,
  spans: ImportedRouteSpan[],
  unit: Unit,
): Promise<Blob> {
  const fonts = fontStacks();
  const logo = await loadLogo();
  // Make sure the faces are loaded before measuring or drawing with them.
  await Promise.all([
    document.fonts.load(`700 40px ${fonts.display}`),
    document.fonts.load(`600 16px ${fonts.body}`),
    document.fonts.load(`400 16px ${fonts.body}`),
  ]).catch(() => undefined);

  const ROW = 52;
  const chartH = 230;
  const headY = 48;
  const titleY = 150;
  const chartY = 214;
  const tableY = chartY + chartH + 64;
  const rows = comparison.rows;
  const height = tableY + 36 + rows.length * ROW + 76 + 64;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't draw the image in this browser.");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = "alphabetic";

  const text = (
    s: string,
    x: number,
    y: number,
    font: string,
    color: string,
    { align = "left", spacing = 0 }: { align?: CanvasTextAlign; spacing?: number } = {},
  ) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    setSpacing(ctx, spacing);
    ctx.fillText(s, x, y);
    setSpacing(ctx, 0);
  };

  // Brand line.
  ctx.fillStyle = BRAND;
  ctx.fillRect(0, 0, W, 8);
  text("ROUTE", PAD, headY + 28, `700 34px ${fonts.display}`, INK, { spacing: 2 });
  const routeW = ctx.measureText("ROUTE").width + 2 * 5;
  text("LAB", PAD + routeW, headY + 28, `700 34px ${fonts.display}`, BRAND, { spacing: 2 });
  const labW = ctx.measureText("LAB").width + 2 * 3;
  const byX = PAD + routeW + labW + 16;
  if (logo) {
    text("BY", byX, headY + 28, `600 15px ${fonts.display}`, MUTED, { spacing: 2.5 });
    const byW = ctx.measureText("BY").width + 2.5 * 2;
    const h = LOGO_HEIGHT;
    ctx.drawImage(logo, byX + byW + 12, headY + 28 - h * 0.78, (logo.naturalWidth / logo.naturalHeight) * h, h);
  } else {
    text("BY ADVENTURIZER", byX, headY + 28, `600 15px ${fonts.display}`, MUTED, { spacing: 2.5 });
  }
  text("EFFORT COMPARISON", W - PAD, headY + 28, `600 15px ${fonts.display}`, MUTED, { align: "right", spacing: 2.5 });

  // Title.
  ctx.font = `700 46px ${fonts.display}`;
  text(fit(ctx, comparison.referenceName, W - 2 * PAD), PAD, titleY, `700 46px ${fonts.display}`, INK);
  text(
    `Reference route · ${formatDistance(comparison.referenceKm, unit)}`,
    PAD,
    titleY + 30,
    `500 18px ${fonts.body}`,
    MUTED,
  );

  // Elevation profile, with each import's stretch shaded in its clip colour.
  const cx = PAD;
  const cw = W - 2 * PAD;
  const total = Math.max(reference.totalKm, 1e-9);
  const x = (km: number) => cx + (km / total) * cw;
  const prof = reference.profile;
  const stride = Math.max(1, Math.floor(prof.length / 900));
  const sampled = prof.filter((_, i) => i % stride === 0 || i === prof.length - 1);
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of sampled) {
    lo = Math.min(lo, p.elevationM);
    hi = Math.max(hi, p.elevationM);
  }
  const pad = Math.max((hi - lo) * 0.12, 1);
  const y = (m: number) => chartY + chartH - ((m - (lo - pad)) / (hi - lo + 2 * pad)) * chartH;

  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const gy = Math.round(chartY + (i / 3) * chartH) + 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, gy);
    ctx.lineTo(cx + cw, gy);
    ctx.stroke();
  }
  spans.forEach((span, i) => {
    const c = CLIP_PALETTE[i % CLIP_PALETTE.length].hex;
    const sx = x(Math.max(0, span.startKm));
    const ex = x(Math.min(reference.totalKm, span.endKm));
    if (ex <= sx) return;
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = c;
    ctx.fillRect(sx, chartY, ex - sx, chartH);
    ctx.globalAlpha = 1;
    ctx.fillStyle = c;
    ctx.fillRect(sx, chartY, ex - sx, 5);
  });
  ctx.beginPath();
  sampled.forEach((p, i) => (i === 0 ? ctx.moveTo(x(p.km), y(p.elevationM)) : ctx.lineTo(x(p.km), y(p.elevationM))));
  ctx.lineTo(x(sampled[sampled.length - 1].km), chartY + chartH);
  ctx.lineTo(x(sampled[0].km), chartY + chartH);
  ctx.closePath();
  ctx.fillStyle = "#e9e5de";
  ctx.fill();
  ctx.beginPath();
  sampled.forEach((p, i) => (i === 0 ? ctx.moveTo(x(p.km), y(p.elevationM)) : ctx.lineTo(x(p.km), y(p.elevationM))));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.stroke();

  // Numbered markers where each import starts, and distance ticks under the chart.
  spans.forEach((span, i) => {
    const sx = x(Math.max(0, span.startKm));
    const ex = x(Math.min(reference.totalKm, span.endKm));
    const mid = Math.min(Math.max((sx + ex) / 2, cx + 14), cx + cw - 14);
    badge(ctx, mid, chartY + 24, i, fonts.display);
  });
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  ticks.forEach((t, i) => {
    const label = toUnit(reference.totalKm * t, unit).toFixed(reference.totalKm * t >= 100 ? 0 : 1);
    text(`${label} ${unit}`, cx + t * cw, chartY + chartH + 26, `500 14px ${fonts.body}`, MUTED, {
      align: i === 0 ? "left" : i === ticks.length - 1 ? "right" : "center",
    });
  });
  if (!reference.hasElevation) {
    text("No elevation data in the reference route", cx + cw / 2, chartY + chartH / 2, `500 15px ${fonts.body}`, MUTED, {
      align: "center",
    });
  }

  // Table.
  const col = { name: PAD + 40, activity: 560, dist: 700, effort: 830, onRoute: 980, eff: W - PAD };
  const head = (s: string, xx: number, align: CanvasTextAlign = "left") =>
    text(s.toUpperCase(), xx, tableY, `600 13px ${fonts.display}`, MUTED, { align, spacing: 1.6 });
  head("Import", col.name);
  head("Activity", col.activity);
  head("Distance", col.dist, "right");
  head("Flat effort", col.effort, "right");
  head("On the route", col.onRoute, "right");
  head("Efficiency", col.eff, "right");
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, tableY + 14.5);
  ctx.lineTo(W - PAD, tableY + 14.5);
  ctx.stroke();

  const cell = (s: string, xx: number, yy: number, bold = false, color = INK, align: CanvasTextAlign = "right") =>
    text(s, xx, yy, `${bold ? 700 : 600} 21px ${fonts.display}`, color, { align });
  rows.forEach((r, i) => {
    const top = tableY + 14 + i * ROW;
    const base = top + ROW / 2 + 7;
    badge(ctx, PAD + 12, top + ROW / 2, i, fonts.display);
    ctx.font = `600 19px ${fonts.body}`;
    text(fit(ctx, r.name, col.activity - col.name - 20), col.name, base, `600 19px ${fonts.body}`, INK);
    text(r.activityType, col.activity, base, `500 16px ${fonts.body}`, MUTED);
    cell(formatDistance(r.rawKm, unit), col.dist, base);
    cell(formatDistance(r.flatEquivalentKm, unit), col.effort, base);
    cell(formatDistance(r.mappedKm, unit), col.onRoute, base);
    cell(r.efficiencyPct === null ? "–" : `${r.efficiencyPct}%`, col.eff, base, true, r.efficiencyPct !== null && r.efficiencyPct >= 100 ? "#1f7a43" : BRAND);
    ctx.strokeStyle = RULE;
    ctx.beginPath();
    ctx.moveTo(PAD, top + ROW + 0.5);
    ctx.lineTo(W - PAD, top + ROW + 0.5);
    ctx.stroke();
  });
  const totalTop = tableY + 14 + rows.length * ROW;
  ctx.fillStyle = INK;
  ctx.fillRect(PAD, totalTop, W - 2 * PAD, 2);
  const tBase = totalTop + 40;
  text("TOTAL", col.name, tBase, `700 16px ${fonts.display}`, MUTED, { spacing: 1.6 });
  cell(formatDistance(comparison.total.rawKm, unit), col.dist, tBase, true);
  cell(formatDistance(comparison.total.flatEquivalentKm, unit), col.effort, tBase, true);
  cell(formatDistance(comparison.total.mappedKm, unit), col.onRoute, tBase, true);
  cell(
    comparison.total.efficiencyPct === null ? "–" : `${comparison.total.efficiencyPct}%`,
    col.eff,
    tBase,
    true,
    BRAND,
  );

  // Footer.
  const fy = height - 52;
  ctx.font = `400 15px ${fonts.body}`;
  text(
    fit(
      ctx,
      "On the route is how far each effort carries you along this route's own terrain (Minetti cost of transport).",
      W - 2 * PAD - 220,
    ),
    PAD,
    fy,
    `400 15px ${fonts.body}`,
    MUTED,
  );
  text(SITE, W - PAD, fy, `700 17px ${fonts.display}`, INK, { align: "right", spacing: 1.5 });

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"),
  );
}

// A numbered dot in clip `index`'s colour.
function badge(ctx: CanvasRenderingContext2D, x: number, y: number, index: number, display: string) {
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fillStyle = CLIP_PALETTE[index % CLIP_PALETTE.length].hex;
  ctx.fill();
  ctx.font = `700 15px ${display}`;
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.fillText(String(index + 1), x, y + 5);
}
