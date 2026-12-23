import { describe, expect, it } from "vitest";
import { allowedOrigins, isAllowedUrl, parseExternalRouteParams } from "./externalRoutes";

describe("parseExternalRouteParams", () => {
  it("reads the route and repeated activities", () => {
    const p = new URLSearchParams(
      "route=https://a.test/r.gpx&activity=https://a.test/1&type=walk&name=Morning+walk&activity=https://a.test/2",
    );
    expect(parseExternalRouteParams(p)).toEqual({
      route: "https://a.test/r.gpx",
      activities: [
        { url: "https://a.test/1", activityType: "walk", name: "Morning walk" },
        { url: "https://a.test/2", activityType: "run", name: "Activity 2" },
      ],
    });
  });
  it("is empty without params", () => {
    expect(parseExternalRouteParams(new URLSearchParams(""))).toEqual({ route: null, activities: [] });
  });
});

describe("allowedOrigins / isAllowedUrl", () => {
  const origins = allowedOrigins("https://vc.example.com/, nonsense", false);
  it("normalizes to origins and drops junk", () => {
    expect(origins).toEqual(["https://vc.example.com"]);
  });
  it("accepts only listed origins", () => {
    expect(isAllowedUrl("https://vc.example.com/c/x/route.gpx", origins)).toBe(true);
    expect(isAllowedUrl("https://evil.example.com/x.gpx", origins)).toBe(false);
    expect(isAllowedUrl("https://vc.example.com.evil.com/x", origins)).toBe(false);
    expect(isAllowedUrl("javascript:alert(1)", origins)).toBe(false);
  });
  it("adds localhost in dev", () => {
    expect(allowedOrigins(undefined, true)).toContain("http://localhost:3000");
  });
});
