import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RouteLab by Adventurizer",
    short_name: "RouteLab",
    description: "Plan and edit GPX routes, and see how far your effort carries you along real terrain.",
    start_url: "/",
    display: "standalone",
    theme_color: "#e34234",
    background_color: "#fbf7ee",
    icons: [
      { src: "/img/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
