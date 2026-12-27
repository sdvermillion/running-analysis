// The canonical origin, used for metadataBase, robots and the sitemap.
// NEXT_PUBLIC_APP_URL overrides it (e.g. for a staging deployment).
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://lab.adventurizer.co").replace(/\/+$/, "");
