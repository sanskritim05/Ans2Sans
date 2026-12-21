/** Routing, cost and geocoding calculations use kilometers internally. */
export const miles = (km: number) => km / 1.609344;

export function fmtMiles(km: number) {
  const mi = miles(km);
  return mi > 0 && mi < 0.05 ? "<0.1 mi" : `${mi.toFixed(1)} mi`;
}
