"use client";

import dynamic from "next/dynamic";
import type { RouteToolMapProps } from "./RouteToolMap";

// maplibre-gl is a large, browser-only dependency — keep it out of the initial
// bundle and load it only once we're on the client.
const RouteToolMap = dynamic(() => import("./RouteToolMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-muted" />,
});

export default function RouteToolMapLoader(props: RouteToolMapProps) {
  return <RouteToolMap {...props} />;
}
