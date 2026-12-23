import { ROUTE_OPTIMIZATION } from "../constants";

/** Titik geografis sederhana (derajat desimal WGS84). */
export type Coordinates = {
  latitude: number;
  longitude: number;
};

const DEG_TO_RAD = Math.PI / 180;

/**
 * Jarak permukaan bumi antara dua titik GPS dalam kilometer dengan rumus
 * Haversine (radius bumi default 6.371 km, lihat ROUTE_OPTIMIZATION).
 *
 *   a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
 *   c = 2 · atan2(√a, √(1−a))
 *   d = R · c
 */
export function haversineDistanceKm(
  from: Coordinates,
  to: Coordinates,
  earthRadiusKm: number = ROUTE_OPTIMIZATION.EARTH_RADIUS_KM,
): number {
  const deltaLat = (to.latitude - from.latitude) * DEG_TO_RAD;
  const deltaLng = (to.longitude - from.longitude) * DEG_TO_RAD;

  const latFrom = from.latitude * DEG_TO_RAD;
  const latTo = to.latitude * DEG_TO_RAD;

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(latFrom) * Math.cos(latTo) * Math.sin(deltaLng / 2) ** 2;

  // Jaga nilai a tetap di [0, 1] agar aman dari galat pembulatan floating point.
  const clamped = Math.min(1, Math.max(0, a));
  const c = 2 * Math.asin(Math.sqrt(clamped));

  return earthRadiusKm * c;
}

/** Memeriksa apakah koordinat berada dalam rentang lintang/bujur yang valid. */
export function isValidCoordinates(point: Coordinates): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    point.longitude >= -180 &&
    point.longitude <= 180
  );
}
