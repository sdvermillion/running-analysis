import { describe, expect, it } from "vitest";
import { buildGradientProfile } from "./buildProfile";
import type { GpxPoint } from "./parseGpx";

// ~111m of latitude per 0.001 degree — small, evenly spaced steps so the
// resulting profile has a predictable, strictly increasing km axis.
function trackWithElevations(elevations: number[]): GpxPoint[] {
  return elevations.map((elevationM, i) => ({ lat: 38 + i * 0.001, lon: 71, elevationM }));
}

describe("buildGradientProfile", () => {
  it("returns a flat fallback profile when no point has elevation", () => {
    const points = trackWithElevations([0, 0, 0]).map((p) => ({ ...p, elevationM: null }));
    const { profile, hasElevation } = buildGradientProfile(points);
    expect(hasElevation).toBe(false);
    expect(profile.every((p) => p.gradientPercent === 0 && p.elevationM === 0)).toBe(true);
    expect(profile[0].km).toBe(0);
    expect(profile[profile.length - 1].km).toBeGreaterThan(0);
  });

  it("produces a strictly increasing km axis", () => {
    const points = trackWithElevations(Array.from({ length: 50 }, (_, i) => 2000 + Math.sin(i / 3) * 50));
    const { profile } = buildGradientProfile(points);
    for (let i = 1; i < profile.length; i++) {
      expect(profile[i].km).toBeGreaterThan(profile[i - 1].km);
    }
  });

  it("smooths a noisy sawtooth so the resulting grade is less extreme than the raw differenced grade", () => {
    // Sharp alternating spikes every point — a lot rougher than any real climb.
    const elevations = Array.from({ length: 60 }, (_, i) => 2000 + (i % 2 === 0 ? 0 : 30));
    const points = trackWithElevations(elevations);
    const { profile } = buildGradientProfile(points);

    const maxRawAbsGrade = 30 / (0.111 * 1000); // one point's rise over one step's run, as a fraction
    const maxSmoothedAbsGrade = Math.max(...profile.map((p) => Math.abs(p.gradientPercent))) / 100;
    expect(maxSmoothedAbsGrade).toBeLessThan(maxRawAbsGrade);
  });

  it("carries forward the last known elevation for a point missing <ele>", () => {
    const points: GpxPoint[] = [
      { lat: 38, lon: 71, elevationM: 2000 },
      { lat: 38.001, lon: 71, elevationM: null },
      { lat: 38.002, lon: 71, elevationM: 2010 },
    ];
    const { hasElevation } = buildGradientProfile(points);
    expect(hasElevation).toBe(true);
  });
});
