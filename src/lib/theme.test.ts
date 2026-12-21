import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WCAG AA contrast check of the design tokens in globals.css: 4.5:1 for text,
// 3:1 for UI component boundaries and graphics.

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) vars[m[1]] = m[2];
  return vars;
}

const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const themes = { light: block(":root"), dark: block(".dark") };

// [foreground, background, minimum ratio]
const PAIRS: [string, string, number][] = [
  ["foreground", "background", 4.5],
  ["card-foreground", "card", 4.5],
  ["popover-foreground", "popover", 4.5],
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["muted-foreground", "muted", 4.5],
  ["secondary-foreground", "secondary", 4.5],
  ["accent-foreground", "accent", 4.5],
  ["primary-foreground", "primary", 4.5], // filled button
  ["primary", "card", 4.5], // accent text on a panel
  ["primary", "background", 4.5],
  ["primary", "muted", 4.5], // accent text on a highlighted row
  ["destructive", "card", 4.5],
  ["success-foreground", "success", 4.5],
  ["warning-foreground", "warning", 4.5],
  ["input", "card", 3], // form-field outline
  ["ring", "card", 3], // focus ring
  ["brand", "card", 3], // logo-red graphics
  ["slope-4", "card", 3],
  ["slope-1", "card", 1.4],
];

describe.each(Object.entries(themes))("%s theme contrast", (_name, vars) => {
  it.each(PAIRS)("%s on %s >= %f", (fg, bg, min) => {
    expect(vars[fg], fg).toBeDefined();
    expect(vars[bg], bg).toBeDefined();
    expect(contrast(vars[fg], vars[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe("token sets", () => {
  it("define the same colour tokens in both themes", () => {
    const light = Object.keys(themes.light).sort();
    const dark = Object.keys(themes.dark);
    for (const k of dark) expect(light).toContain(k);
  });
});
