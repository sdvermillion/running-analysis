import { describe, expect, it, vi } from "vitest";
import { brouterProvider, parseBrouterGeoJson } from "./brouter";
import { routeLeg, type RoutingProvider } from "./routing";

const A = { lat: 51.5, lon: -0.12 };
const B = { lat: 51.51, lon: -0.11 };

describe("routeLeg", () => {
  it("uses the provider's route", async () => {
    const provider: RoutingProvider = async () => [
      { lat: 1, lon: 1, elevationM: 5 },
      { lat: 2, lon: 2, elevationM: 6 },
      { lat: 3, lon: 3, elevationM: 7 },
    ];
    const leg = await routeLeg(A, B, "trekking", provider);
    expect(leg.fellBack).toBe(false);
    expect(leg.points).toHaveLength(3);
  });

  it("draws a straight line without calling the provider for 'straight'", async () => {
    const provider = vi.fn();
    const leg = await routeLeg(A, B, "straight", provider);
    expect(provider).not.toHaveBeenCalled();
    expect(leg).toEqual({
      fellBack: false,
      points: [
        { lat: A.lat, lon: A.lon, elevationM: null },
        { lat: B.lat, lon: B.lon, elevationM: null },
      ],
    });
  });

  it("falls back to a straight line when the provider throws or returns nothing", async () => {
    for (const provider of [
      async () => {
        throw new Error("offline");
      },
      async () => [],
    ] as RoutingProvider[]) {
      const leg = await routeLeg(A, B, "trekking", provider);
      expect(leg.fellBack).toBe(true);
      expect(leg.points).toHaveLength(2);
    }
  });
});

describe("brouter", () => {
  it("parses [lon, lat, ele] coordinates", () => {
    const pts = parseBrouterGeoJson({
      features: [{ geometry: { coordinates: [[-0.1, 51.5, 8], [-0.2, 51.6]] } }],
    });
    expect(pts).toEqual([
      { lat: 51.5, lon: -0.1, elevationM: 8 },
      { lat: 51.6, lon: -0.2, elevationM: null },
    ]);
  });

  it("rejects an unexpected payload", () => {
    expect(() => parseBrouterGeoJson({})).toThrow();
  });

  it("builds the request and throws on HTTP errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal("fetch", fetchMock);
    await expect(brouterProvider(A, B, "gravel")).rejects.toThrow();
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("lonlats=-0.12%2C51.5%7C-0.11%2C51.51");
    expect(url).toContain("profile=gravel");
    vi.unstubAllGlobals();
  });
});
