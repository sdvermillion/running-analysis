// { km: cumulative route km, gradientPercent: grade of the segment ending at
// this km, elevationM: smoothed elevation at this km }
export interface RouteGradientPoint {
  km: number;
  gradientPercent: number;
  elevationM: number;
}

// Index of the last entry at or before km in an ascending array of km values.
export function indexAtKm(kms: ArrayLike<number>, km: number): number {
  let lo = 0;
  let hi = kms.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (kms[mid] <= km) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
