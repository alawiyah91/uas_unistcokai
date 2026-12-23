import { FORECAST } from "../constants";
import { roundTo } from "../math";

/**
 * Fungsi murni (tanpa database / efek samping) untuk Fitur AI 1:
 * Weighted Moving Average, backtest MAE, dan rekomendasi restock.
 */

export type WmaOptions = {
  /** Jumlah periode terakhir yang dipakai. Default: FORECAST.WMA_WINDOW (8). */
  window?: number;
  /** Bobot terbaru -> terlama. Default: FORECAST.WMA_WEIGHTS ([8,7,...,1]). */
  weights?: readonly number[];
};

// roundTo kini tinggal di src/lib/math.ts; diekspor ulang agar impor lama tetap jalan.
export { roundTo };

/**
 * Weighted Moving Average atas deret nilai yang terurut dari LAMA -> BARU.
 *
 * - Hanya `window` nilai terakhir yang dipakai.
 * - `weights[0]` adalah bobot untuk nilai TERBARU, `weights[1]` untuk nilai
 *   sebelumnya, dan seterusnya.
 * - Bila histori lebih pendek dari `window` (tetapi >= 1), bobot tetap diambil
 *   dari awal array dan dinormalisasi dengan jumlah bobot yang terpakai.
 *
 * @returns nilai WMA, atau `null` bila tidak ada data / bobot tidak valid.
 */
export function weightedMovingAverage(
  valuesOldestFirst: readonly number[],
  options: WmaOptions = {},
): number | null {
  const maxWindow = options.window ?? FORECAST.WMA_WINDOW;
  const weights = options.weights ?? FORECAST.WMA_WEIGHTS;

  if (valuesOldestFirst.length === 0 || maxWindow <= 0 || weights.length === 0) {
    return null;
  }

  // Ambil maksimal `maxWindow` nilai terakhir, tetap terurut lama -> baru.
  const recentValues = valuesOldestFirst.slice(-maxWindow);
  const count = Math.min(recentValues.length, weights.length);
  if (count <= 0) return null;

  const usedValues = recentValues.slice(-count);
  let weightedSum = 0;
  let totalWeight = 0;

  for (let i = 0; i < count; i++) {
    const weight = weights[i];
    if (!Number.isFinite(weight) || weight < 0) return null;

    // i = 0 -> nilai terbaru (elemen terakhir), i = 1 -> sebelumnya, dst.
    const value = usedValues[count - 1 - i];
    weightedSum += weight * value;
    totalWeight += weight;
  }

  return totalWeight > 0 ? weightedSum / totalWeight : null;
}

export type BacktestResult = {
  /** Prediksi WMA untuk minggu terakhir, dihitung tanpa memakai minggu itu. */
  predicted: number;
  /** Penjualan aktual minggu terakhir. */
  actual: number;
  /** |predicted - actual| */
  absoluteError: number;
};

/**
 * Backtest satu langkah ke depan untuk evaluasi MAE.
 *
 * Minggu terakhir dalam deret dijadikan "masa depan": prediksinya dihitung
 * dengan WMA dari minggu-minggu SEBELUMNYA saja, lalu dibandingkan dengan
 * penjualan aktual minggu terakhir tersebut.
 *
 * @returns `null` bila data kurang dari 2 minggu.
 */
export function backtestLastWeek(
  valuesOldestFirst: readonly number[],
  options: WmaOptions = {},
): BacktestResult | null {
  if (valuesOldestFirst.length < 2) return null;

  const historyBeforeLastWeek = valuesOldestFirst.slice(0, -1);
  const predicted = weightedMovingAverage(historyBeforeLastWeek, options);
  if (predicted === null) return null;

  const actual = valuesOldestFirst[valuesOldestFirst.length - 1];

  return {
    predicted,
    actual,
    absoluteError: Math.abs(predicted - actual),
  };
}

/**
 * Mean Absolute Error: rata-rata dari kumpulan galat absolut.
 * @returns `null` bila tidak ada sampel.
 */
export function meanAbsoluteError(absoluteErrors: readonly number[]): number | null {
  if (absoluteErrors.length === 0) return null;

  const total = absoluteErrors.reduce((sum, error) => sum + error, 0);
  return total / absoluteErrors.length;
}

export type RestockRecommendationInput = {
  predictedDemand: number;
  safetyStock: number;
  currentStock: number;
};

/**
 * rekomendasi_restock = max(0, (prediksi_permintaan + safety_stock) - stok_saat_ini)
 * sesuai PRD bagian 4.1. Hasil dibulatkan 2 desimal.
 */
export function calculateRecommendedRestock({
  predictedDemand,
  safetyStock,
  currentStock,
}: RestockRecommendationInput): number {
  const recommendation = Math.max(0, predictedDemand + safetyStock - currentStock);
  return roundTo(recommendation, 2);
}
