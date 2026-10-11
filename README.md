# running-analysis

A stand-alone route tool. Load a GPX as the **reference route**, drag across its elevation chart to select a section (distance, gain/loss, grade, and flat-equivalent effort via the Minetti cost-of-transport model), then import other GPX activities and see how far their effort would carry you along the reference route's terrain.

Everything runs in the browser; GPX files are never uploaded.

```
npm install
npm run dev     # http://localhost:3000
npm test
```

Next.js 16, React 19, Tailwind 4, MapLibre GL (satellite imagery and 3D terrain from free, keyless tile sources).
