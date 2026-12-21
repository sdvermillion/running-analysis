/**
 * Minetti et al. 2002, "Energy cost of walking and running at extreme uphill
 * and downhill slopes," J Appl Physiol 93:1039-1046. 5th-order polynomial
 * regressions (R² = 0.999) fit to treadmill measurements at slopes from
 * -45% to +45%:
 *
 *   Cw(i) = 280.5i^5 - 58.7i^4 - 76.8i^3 + 51.9i^2 + 19.6i + 2.5
 *   Cr(i) = 155.4i^5 - 30.4i^4 - 43.3i^3 + 46.3i^2 + 19.5i + 3.6
 *
 * Both in J·kg⁻¹·m⁻¹ (mass-specific, speed-independent). i is gradient as a
 * fraction (rise/run), positive uphill.
 */

const GRADIENT_MIN = -0.45;
const GRADIENT_MAX = 0.45;

function clampGradient(gradient: number): number {
  return Math.max(GRADIENT_MIN, Math.min(GRADIENT_MAX, gradient));
}

export function costOfTransportWalk(gradient: number): number {
  const i = clampGradient(gradient);
  return 280.5 * i ** 5 - 58.7 * i ** 4 - 76.8 * i ** 3 + 51.9 * i ** 2 + 19.6 * i + 2.5;
}

export function costOfTransportRun(gradient: number): number {
  const i = clampGradient(gradient);
  return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
}

export function costOfTransport(activityType: "run" | "walk", gradient: number): number {
  return activityType === "run" ? costOfTransportRun(gradient) : costOfTransportWalk(gradient);
}
