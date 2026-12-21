import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "@/lib/themeScript";
import { cn } from "@/lib/utils";

// Body face: Barlow, the humanist sibling of the Barlow Condensed display face.
const barlow = Barlow({ weight: ["400", "500", "600", "700"], subsets: ["latin"], variable: "--font-sans" });

// Display face: a condensed grotesk used for headings, uppercase labels and
// big numbers (font-display), matching the other Adventurizer apps.
const barlowCondensed = Barlow_Condensed({
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-display",
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL;

const title = "RouteLab by Adventurizer";
const description =
  "Plan and edit GPX routes on the map, then see how far your effort carries you along real terrain.";

// Icons come from the app/icon.png and app/apple-icon.png file conventions,
// the share image from app/opengraph-image.tsx, the web manifest from app/manifest.ts.
export const metadata: Metadata = {
  metadataBase: appUrl ? new URL(appUrl) : undefined,
  title,
  description,
  openGraph: { title, description, siteName: "Adventurizer", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  themeColor: "#e03910",
  // Draw under the notch and home bar; floating UI pads itself with env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn(barlow.variable, barlowCondensed.variable)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
        <Analytics />
      </body>
    </html>
  );
}
