import { ROUTE_OPTIMIZATION, ROUTE_URGENCY } from "../constants";
import { roundTo } from "../math";
import { haversineDistanceKm, type Coordinates } from "./geo";

/**
 * Fungsi murni (tanpa database / efek samping) untuk Fitur AI 2:
 * evaluasi jarak rute, Nearest Neighbor Heuristic (TSP), dan penghematan.
 */

/** Titik toko yang akan dikunjungi; `id` = id toko (untuk tie-break deterministik). */
export type RouteStopPoint = Coordinates & {
  id: number;
};

export type RouteLeg = {
  storeId: number;
  /** Jarak dari titik sebelumnya (depot atau toko sebelumnya) ke toko ini, dalam km. */
  distanceFromPrevKm: number;
};

export type RouteEvaluation = {
  /** Jarak tiap leg sesuai urutan kunjungan (belum termasuk leg kembali ke depot). */
  legs: RouteLeg[];
  /** Jarak dari toko terakhir kembali ke depot (km); 0 bila tidak ada toko. */
  returnToDepotKm: number;
  /** Total jarak depot -> seluruh toko (sesuai urutan) -> depot (km). */
  totalDistanceKm: number;
};

/**
 * Menghitung jarak tiap leg dan total jarak tempuh untuk urutan toko tertentu:
 * depot -> toko[0] -> toko[1] -> ... -> toko[n-1] -> depot.
 *
 * Nilai yang dikembalikan belum dibulatkan; pembulatan dilakukan saat disimpan.
 */
export function evaluateRoute(
  depot: Coordinates,
  orderedStops: readonly RouteStopPoint[],
): RouteEvaluation {
  const legs: RouteLeg[] = [];
  let previous: Coordinates = depot;
  let total = 0;

  for (const stop of orderedStops) {
    const distance = haversineDistanceKm(previous, stop);
    legs.push({ storeId: stop.id, distanceFromPrevKm: distance });
    total += distance;
    previous = stop;
  }

  const returnToDepotKm =
    orderedStops.length > 0 ? haversineDistanceKm(previous, depot) : 0;
  total += returnToDepotKm;

  return { legs, returnToDepotKm, totalDistanceKm: total };
}

const TIE_EPSILON_KM = 1e-12;

/**
 * Nearest Neighbor Heuristic untuk Traveling Salesperson Problem (TSP):
 * mulai dari depot, pada setiap langkah pilih toko belum dikunjungi yang
 * paling dekat dengan posisi saat ini (jarak Haversine). Jika jarak seri,
 * dipilih `id` toko terkecil agar hasil deterministik.
 *
 * Rute resultan selalu ditutup kembali ke depot saat dievaluasi dengan
 * `evaluateRoute`.
 */
export function nearestNeighborOrder(
  depot: Coordinates,
  stops: readonly RouteStopPoint[],
): RouteStopPoint[] {
  const remaining = [...stops];
  const ordered: RouteStopPoint[] = [];
  let current: Coordinates = depot;

  while (remaining.length > 0) {
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const distance = haversineDistanceKm(current, candidate);

      const isBetter =
        bestIndex === -1 ||
        distance < bestDistance - TIE_EPSILON_KM ||
        (Math.abs(distance - bestDistance) <= TIE_EPSILON_KM &&
          candidate.id < remaining[bestIndex].id);

      if (isBetter) {
        bestIndex = i;
        bestDistance = distance;
      }
    }

    const [next] = remaining.splice(bestIndex, 1);
    ordered.push(next);
    current = next;
  }

  return ordered;
}

/** Titik toko dengan skor urgensi OOS (hasil modul prediksi restock). */
export type WeightedRouteStopPoint = RouteStopPoint & {
  /** Skor urgensi toko: makin tinggi, makin diprioritaskan (mis. banyak produk Kritis). */
  urgencyScore: number;
};

/**
 * Weighted Nearest Neighbor Heuristic (Weighted VRP sederhana, PRD 6.2):
 * mulai dari depot, setiap langkah memilih toko belum dikunjungi dengan
 * "jarak efektif" terkecil:
 *
 *   efektif = jarakHaversine(km) − λ × (skorUrgensi / skorMaks) × URGENCY_KM
 *
 * Suku kedua membuat toko berstatus Kritis (skor urgensi tinggi) lebih mungkin
 * dipilih lebih awal, tanpa mengabaikan efisiensi jarak. Jika seri, dipilih
 * id toko terkecil agar hasil deterministik.
 */
export function weightedNearestNeighborOrder(
  depot: Coordinates,
  stops: readonly WeightedRouteStopPoint[],
  lambda: number = ROUTE_URGENCY.WEIGHT,
  urgencyKm: number = ROUTE_URGENCY.URGENCY_KM_EQUIVALENT,
): WeightedRouteStopPoint[] {
  const remaining = [...stops];
  const ordered: WeightedRouteStopPoint[] = [];
  let current: Coordinates = depot;

  const maxScore = Math.max(...stops.map((stop) => stop.urgencyScore), 0) || 1;

  while (remaining.length > 0) {
    let bestIndex = -1;
    let bestEffective = Number.POSITIVE_INFINITY;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const distance = haversineDistanceKm(current, candidate);
      const urgencyBonus =
        lambda * (Math.max(0, candidate.urgencyScore) / maxScore) * urgencyKm;
      const effective = distance - urgencyBonus;

      const isBetter =
        bestIndex === -1 ||
        effective < bestEffective - TIE_EPSILON_KM ||
        (Math.abs(effective - bestEffective) <= TIE_EPSILON_KM &&
          candidate.id < remaining[bestIndex].id);

      if (isBetter) {
        bestIndex = i;
        bestEffective = effective;
      }
    }

    const [next] = remaining.splice(bestIndex, 1);
    ordered.push(next);
    current = next;
  }

  return ordered;
}

export type RouteSavings = {
  savingsKm: number;
  savingsPercent: number;
};

/**
 * Perbandingan rute optimal terhadap rute awal:
 *   savingsKm      = initial - optimized
 *   savingsPercent = (savingsKm / initial) x 100
 *
 * Bila jarak awal 0 (tidak ada toko), keduanya 0.
 */
export function calculateRouteSavings(
  initialDistanceKm: number,
  optimizedDistanceKm: number,
): RouteSavings {
  if (!(initialDistanceKm > 0)) {
    return { savingsKm: 0, savingsPercent: 0 };
  }

  const savingsKm = initialDistanceKm - optimizedDistanceKm;

  return {
    savingsKm: roundTo(savingsKm, 2),
    savingsPercent: roundTo((savingsKm / initialDistanceKm) * 100, 2),
  };
}

/**
 * Estimasi durasi kunjungan (menit) = waktu tempuh (jarak / kecepatan rata-rata)
 * + waktu layanan per toko. Parameter diambil dari ROUTE_OPTIMIZATION.
 */
export function estimateRouteDurationMinutes(
  distanceKm: number,
  stopCount: number,
  averageSpeedKmh: number = ROUTE_OPTIMIZATION.AVERAGE_SPEED_KMH,
  serviceTimeMinutes: number = ROUTE_OPTIMIZATION.SERVICE_TIME_MINUTES,
): number {
  if (!(averageSpeedKmh > 0)) return Math.round(stopCount * serviceTimeMinutes);

  const travelMinutes = (distanceKm / averageSpeedKmh) * 60;
  const serviceMinutes = stopCount * serviceTimeMinutes;

  return Math.round(travelMinutes + serviceMinutes);
}
