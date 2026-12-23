// Routes handed in by link, e.g. the Virtual Challenge dashboard opening
// lab.adventurizer.co/?route=<gpx url>&activity=<gpx url>&activity=<gpx url>.
// Only GPX served from an allowed origin is fetched, so a crafted link can't
// make this page request arbitrary hosts.

export const EXTERNAL_FILE_PREFIX = "url:";
export const MAX_EXTERNAL_ACTIVITIES = 30;

export interface ExternalActivity {
  url: string;
  // How the activity was done: it sets which effort curve prices it.
  activityType: "run" | "walk";
  name: string;
}

export interface ExternalRouteRequest {
  route: string | null;
  activities: ExternalActivity[];
}

// Origins come from NEXT_PUBLIC_ROUTE_SOURCE_ORIGINS (comma-separated), plus
// localhost in development.
export function allowedOrigins(env: string | undefined, dev: boolean): string[] {
  const listed = (env ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((s) => {
      try {
        return [new URL(s).origin];
      } catch {
        return [];
      }
    });
  return dev ? [...listed, "http://localhost:3000", "http://localhost:3001"] : listed;
}

export function isAllowedUrl(raw: string, origins: string[]): boolean {
  try {
    const url = new URL(raw);
    return (url.protocol === "https:" || url.protocol === "http:") && origins.includes(url.origin);
  } catch {
    return false;
  }
}

// `activity`, `type` and `name` are repeated in step: the nth type and name
// belong to the nth activity. A missing or unknown type means a run.
export function parseExternalRouteParams(params: URLSearchParams): ExternalRouteRequest {
  const urls = params.getAll("activity");
  const types = params.getAll("type");
  const names = params.getAll("name");
  const activities: ExternalActivity[] = [];
  urls.forEach((url, i) => {
    if (!url || activities.length >= MAX_EXTERNAL_ACTIVITIES) return;
    activities.push({
      url,
      activityType: types[i] === "walk" ? "walk" : "run",
      name: names[i]?.trim() || `Activity ${i + 1}`,
    });
  });
  return { route: params.get("route") || null, activities };
}

export function hasExternalRequest(req: ExternalRouteRequest): boolean {
  return req.route !== null || req.activities.length > 0;
}
