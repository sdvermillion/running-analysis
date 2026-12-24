# RouteLab

A GPX route editor and analyser, in the spirit of [gpx.studio](https://gpx.studio/). Open one or more GPX files, manage them in the file panel (rename, recolor, reorder, duplicate, hide, export, delete, undo/redo), and use the active file as the **reference route**: drag across its elevation chart to select a section (distance, gain/loss, grade, and flat-equivalent effort via the Minetti cost-of-transport model), then import other GPX activities and see how far their effort would carry you along the reference route's terrain.

Everything runs in the browser; GPX files are never uploaded, with one opt-in exception: **Share > Copy link** uploads the active route (and, if you choose, your imported routes as distance and elevation only, with no coordinates) to a private Vercel Blob store behind an unguessable `/s/<id>` link. Timestamps are stripped. The link expires and the data is deleted after 90 days (Blob `ttlDays`); the browser that made the link can remove it earlier from **Share > Links you've shared** (the list is kept in that browser only). Image and CSV exports stay local.

```
npm install
npm run dev     # http://localhost:3000
npm test
```

Next.js 16, React 19, Tailwind 4, MapLibre GL (satellite imagery and 3D terrain from free, keyless tile sources).

Drawing: pick **New route** (or **Extend** on an open file), click the map to add points. Legs snap to paths/roads through [BRouter](https://brouter.de) (keyless; pick a profile or "Straight line"). Drag points to move them, click the line to add one, right-click to delete; drop waypoints with the Waypoint tool.

Map: the layers button switches basemap (Satellite, OpenStreetMap, OpenTopoMap, CyclOSM), adds overlays (hillshade, waymarked hiking/cycling trails), colors the route by slope and toggles distance markers and 3D terrain. Search finds places; the locate control centers on you. Shortcuts: S select, E extend, N new route, W waypoint, Esc, Ctrl+Z / Ctrl+Shift+Z.

Roadmap: file tools (merge, split, crop, reverse, reduce points), time/speed editing, persistence in IndexedDB.

Branding: RouteLab is "by Adventurizer". The logo lives in `public/img/adventurizer_logo.svg`, app icons in `src/app/icon.png` / `apple-icon.png`, the share image in `src/app/opengraph-image.tsx` (fonts in `assets/fonts`), and the display face (Barlow Condensed, `font-display`) is set up in `src/app/layout.tsx`.
