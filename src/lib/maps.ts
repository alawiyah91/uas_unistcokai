import { isValidCoordinates } from "./routing/geo";

/**
 * Pembentuk tautan navigasi Google Maps untuk toko/warung.
 * Fungsi murni (tanpa DOM) agar mudah diuji dan dipakai di server maupun client.
 */

export type MapsLocation = {
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
};

export const GOOGLE_MAPS_DIR_BASE =
  "https://www.google.com/maps/dir/?api=1&destination=";
export const GOOGLE_MAPS_SEARCH_BASE =
  "https://www.google.com/maps/search/?api=1&query=";

/**
 * URL Google Maps untuk sebuah lokasi:
 * - Bila koordinat tersedia & valid (lat -90..90, lng -180..180):
 *   navigasi/arah -> https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>
 * - Bila tidak ada/tidak valid:
 *   pencarian alamat -> https://www.google.com/maps/search/?api=1&query=<encodeURIComponent(alamat)>
 */
export function buildGoogleMapsUrl(location: MapsLocation): string {
  const { latitude, longitude, address } = location;

  if (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    isValidCoordinates({ latitude, longitude })
  ) {
    return `${GOOGLE_MAPS_DIR_BASE}${latitude},${longitude}`;
  }

  const query = encodeURIComponent((address ?? "").trim());
  return `${GOOGLE_MAPS_SEARCH_BASE}${query}`;
}
