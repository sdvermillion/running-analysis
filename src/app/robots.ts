import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

export default function robots(): MetadataRoute.Robots {
  return {
    // Shared links (/s/<id>) are private to whoever was sent them.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/s/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
