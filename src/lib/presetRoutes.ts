// Reference routes offered on the empty state. The GPX files live in
// public/routes (the Pamir one is thinned with scripts/simplify-gpx.mjs).
export interface PresetRoute {
  id: string;
  name: string;
  url: string;
  // Shown under the name, e.g. "Tajikistan · ~280 km".
  detail: string;
}

export const PRESET_ROUTES: PresetRoute[] = [
  { id: "socotra-traverse", name: "Socotra Traverse", url: "/routes/socotra-traverse.gpx", detail: "Yemen · ~195 km" },
  { id: "pamir-traverse", name: "Pamir Traverse", url: "/routes/pamir-traverse.gpx", detail: "Tajikistan · ~280 km" },
];
