import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Geist } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";
import { cn } from "@/lib/utils";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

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
  themeColor: "#e34234",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn(geist.variable, barlowCondensed.variable)}>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
