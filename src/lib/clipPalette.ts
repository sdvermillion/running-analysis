// A palette cycled by clip index — an imported clip's track is purely visual
// (just the terrain shape, like the reference chart), so color
// is the only thing that tells clips apart; names, reordering and removal live
// in the "Import route" popover's list instead, not on the track. The same
// color tints the clip's converted span on the reference chart so the two
// tracks visibly pair up (and, as `hex`, the same span on the map, whose paint
// values are literal colors rather than Tailwind classes — these match the
// -500 shades above). Full class strings (not built dynamically) so
// Tailwind can see them.
export const CLIP_PALETTE = [
  {
    stroke: "stroke-amber-500",
    fill: "fill-amber-500/10",
    dot: "bg-amber-500",
    span: "bg-amber-500/30",
    hex: "#f59e0b",
  },
  {
    stroke: "stroke-sky-500",
    fill: "fill-sky-500/10",
    dot: "bg-sky-500",
    span: "bg-sky-500/30",
    hex: "#0ea5e9",
  },
  {
    stroke: "stroke-fuchsia-500",
    fill: "fill-fuchsia-500/10",
    dot: "bg-fuchsia-500",
    span: "bg-fuchsia-500/30",
    hex: "#d946ef",
  },
  {
    stroke: "stroke-emerald-500",
    fill: "fill-emerald-500/10",
    dot: "bg-emerald-500",
    span: "bg-emerald-500/30",
    hex: "#10b981",
  },
];
