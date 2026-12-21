import { costOfTransport } from "@/lib/minetti";
import type { RouteGradientPoint } from "@/lib/routeProfile";

// Cumulative Minetti cost of transport (J/kg) at each point in a gradient
// profile — used for the reference route's own curves and for each imported
// activity's profile.
export function buildCumulativeCost(profile: RouteGradientPoint[], activityType: "run" | "walk"): number[] {
  const cumulative: number[] = [0];
  for (let i = 1; i < profile.length; i++) {
    const segmentKm = profile[i].km - profile[i - 1].km;
    const segmentCost =
      segmentKm > 0 ? costOfTransport(activityType, profile[i].gradientPercent / 100) * (segmentKm * 1000) : 0;
    cumulative.push(cumulative[i - 1] + segmentCost);
  }
  return cumulative;
}
