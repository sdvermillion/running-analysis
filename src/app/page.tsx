import RouteTool from "@/components/RouteTool";
import { SITE_URL } from "@/lib/siteUrl";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "RouteLab",
  url: SITE_URL,
  description:
    "A free GPX route editor and analyser. Plan routes on the map, read elevation and grade, and see how far your effort carries you along real terrain.",
  applicationCategory: "SportsApplication",
  operatingSystem: "Any (web browser)",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  publisher: { "@type": "Organization", name: "Adventurizer", url: "https://adventurizer.co" },
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <RouteTool />
    </>
  );
}
