import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The link preview for shared URLs: ink background with a faint vermilion
// glow, the Adventurizer logo and the product name in the display face.
export const alt = "RouteLab by Adventurizer — plan and edit GPX routes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#2e3a4f";
const PARCHMENT = "#f5ecd9";
const VERMILION = "#e34234";

export default async function Image() {
  const [logo, bold, semibold] = await Promise.all([
    // Literal paths so the bundler traces just these files.
    readFile(join(process.cwd(), "public/img/adventurizer_logo.svg")),
    readFile(join(process.cwd(), "assets/fonts/BarlowCondensed-Bold.ttf")),
    readFile(join(process.cwd(), "assets/fonts/BarlowCondensed-SemiBold.ttf")),
  ]);
  const logoUri = `data:image/svg+xml;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 80px",
          color: PARCHMENT,
          fontFamily: "Barlow Condensed",
          // Satori only paints gradients via backgroundImage, not `background`.
          backgroundColor: INK,
          backgroundImage: `radial-gradient(circle at 85% 20%, rgba(227,66,52,0.35) 0%, rgba(46,58,79,0) 55%)`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={logoUri} width={276} height={114} />
        <div
          style={{
            display: "flex",
            marginTop: 40,
            fontSize: 150,
            fontWeight: 700,
            lineHeight: 0.95,
            textTransform: "uppercase",
          }}
        >
          <span>Route</span>
          <span style={{ color: VERMILION }}>Lab</span>
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 40, fontWeight: 600, letterSpacing: 4, opacity: 0.85 }}>
          PLAN, EDIT AND ANALYSE ROUTES
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Barlow Condensed", data: bold, weight: 700, style: "normal" },
        { name: "Barlow Condensed", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
