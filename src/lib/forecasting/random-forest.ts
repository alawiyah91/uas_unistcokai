import { FORECAST } from "../constants";
import { getCalendarFeatures, type CalendarFeatures } from "./features";

/**
 * Implementasi murni (tanpa dependensi eksternal / database) untuk Fitur AI 1
 * sesuai PRD 6.1:
 *
 *   - Random Forest Regressor untuk regresi deret waktu (model utama),
 *   - Linear Regression per toko–SKU sebagai baseline pembanding,
 *   - metrik evaluasi MAE, RMSE, dan MAPE pada data uji (80% latih / 20% uji).
 *
 * Model dilatih dari fitur lag penjualan mingguan + fitur kalender (awal/akhir
 * bulan dan pekan hari raya), lalu memprediksi permintaan 7 hari ke depan (ŷ).
 * Seluruh keacakan memakai seed tetap sehingga hasil dapat direproduksi.
 */

// ---------------------------------------------------------------------------
// PRNG deterministik (mulberry32) + utilitas
// ---------------------------------------------------------------------------
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleDeterministic<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Rekayasa fitur
// ---------------------------------------------------------------------------
export const FEATURE_NAMES = [
  "lag1",
  "lag2",
  "lag3",
  "rollingMean3",
  "trend",
  "weekOfMonthSin",
  "weekOfMonthCos",
  "isEarlyMonth",
  "isEndMonth",
  "isHoliday",
  "weekOfYearSin",
  "weekOfYearCos",
] as const;

/**
 * Membentuk vektor fitur untuk memprediksi penjualan satu minggu ke depan.
 *
 * @param lagsOldestFirst penjualan mingguan aktual terakhir (lama → baru),
 *        minimal `FORECAST.LAG_WEEKS` nilai.
 * @param targetDate tanggal akhir minggu yang diprediksi (untuk fitur kalender).
 * @param trendIndex indeks waktu (jumlah minggu sejak awal deret) untuk tren.
 */
export function buildFeatureVector(
  lagsOldestFirst: readonly number[],
  targetDate: Date | string,
  trendIndex: number,
): number[] {
  const lags = lagsOldestFirst.slice(-FORECAST.LAG_WEEKS);
  // Lengkapi dengan nilai paling lama bila histori kurang dari LAG_WEEKS.
  while (lags.length < FORECAST.LAG_WEEKS) {
    lags.unshift(lags[0] ?? 0);
  }
  const lag1 = lags[lags.length - 1];
  const lag2 = lags[lags.length - 2];
  const lag3 = lags[lags.length - 3];
  const rollingMean3 = (lag1 + lag2 + lag3) / 3;
  const calendar: CalendarFeatures = getCalendarFeatures(targetDate);

  return [
    lag1,
    lag2,
    lag3,
    rollingMean3,
    trendIndex / 10,
    calendar.weekOfMonthSin,
    calendar.weekOfMonthCos,
    calendar.isEarlyMonth,
    calendar.isEndMonth,
    calendar.isHoliday,
    calendar.weekOfYearSin,
    calendar.weekOfYearCos,
  ];
}

// ---------------------------------------------------------------------------
// Pohon regresi (CART) + Random Forest Regressor
// ---------------------------------------------------------------------------
export type TrainingSample = {
  x: number[];
  y: number;
};

type TreeNode =
  | { kind: "leaf"; value: number }
  | { kind: "split"; feature: number; threshold: number; left: TreeNode; right: TreeNode };

export type RegressionTree = {
  root: TreeNode;
  featureCount: number;
};

export type RandomForestOptions = {
  trees?: number;
  maxDepth?: number;
  minSamplesLeaf?: number;
  featureSubset?: number;
  seed?: number;
};

export type RandomForest = {
  trees: RegressionTree[];
  options: Required<RandomForestOptions>;
};

type IndexedSample = { x: number[]; y: number };

function meanOf(samples: readonly IndexedSample[]): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const sample of samples) sum += sample.y;
  return sum / samples.length;
}

/** Jumlah kuadrat galat (SSE) dari sekumpulan sampel terhadap rata-ratanya. */
function sumSquaredError(samples: readonly IndexedSample[]): number {
  if (samples.length === 0) return 0;
  const mean = meanOf(samples);
  let sse = 0;
  for (const sample of samples) {
    const diff = sample.y - mean;
    sse += diff * diff;
  }
  return sse;
}

type BestSplit = {
  feature: number;
  threshold: number;
  gain: number;
  left: IndexedSample[];
  right: IndexedSample[];
} | null;

function findBestSplit(
  samples: readonly IndexedSample[],
  featureIndices: readonly number[],
  minSamplesLeaf: number,
): BestSplit {
  const parentError = sumSquaredError(samples);
  if (parentError <= 1e-12) return null;

  let best: BestSplit = null;

  for (const feature of featureIndices) {
    // Urutkan nilai fitur unik.
    const values = samples.map((sample) => sample.x[feature]).sort((a, b) => a - b);
    const thresholds: number[] = [];
    for (let i = 1; i < values.length; i++) {
      if (values[i] > values[i - 1]) {
        thresholds.push((values[i] + values[i - 1]) / 2);
      }
    }

    for (const threshold of thresholds) {
      const left: IndexedSample[] = [];
      const right: IndexedSample[] = [];
      for (const sample of samples) {
        if (sample.x[feature] <= threshold) left.push(sample);
        else right.push(sample);
      }
      if (left.length < minSamplesLeaf || right.length < minSamplesLeaf) continue;

      const gain = parentError - sumSquaredError(left) - sumSquaredError(right);
      if (gain > 1e-9 && (best === null || gain > best.gain + 1e-12)) {
        best = { feature, threshold, gain, left, right };
      }
    }
  }

  return best;
}

function buildTree(
  samples: readonly IndexedSample[],
  featureCount: number,
  options: { maxDepth: number; minSamplesLeaf: number; featureSubset: number },
  rng: () => number,
  depth: number,
): TreeNode {
  if (
    depth >= options.maxDepth ||
    samples.length < options.minSamplesLeaf * 2 ||
    sumSquaredError(samples) <= 1e-9
  ) {
    return { kind: "leaf", value: meanOf(samples) };
  }

  // Random subspace: pilih sebagian fitur secara acak untuk setiap split.
  const allFeatures = Array.from({ length: featureCount }, (_, index) => index);
  const featureIndices = shuffleDeterministic(allFeatures, rng).slice(
    0,
    Math.max(1, Math.min(options.featureSubset, featureCount)),
  );

  const split = findBestSplit(samples, featureIndices, options.minSamplesLeaf);
  if (!split) return { kind: "leaf", value: meanOf(samples) };

  return {
    kind: "split",
    feature: split.feature,
    threshold: split.threshold,
    left: buildTree(split.left, featureCount, options, rng, depth + 1),
    right: buildTree(split.right, featureCount, options, rng, depth + 1),
  };
}

function predictTree(node: TreeNode, x: readonly number[]): number {
  let current = node;
  while (current.kind === "split") {
    current = x[current.feature] <= current.threshold ? current.left : current.right;
  }
  return current.value;
}

/** Melatih Random Forest Regressor (bagging + random subspace) secara deterministik. */
export function trainRandomForest(
  samples: readonly TrainingSample[],
  options: RandomForestOptions = {},
): RandomForest {
  const resolved: Required<RandomForestOptions> = {
    trees: options.trees ?? FORECAST.RF_TREES,
    maxDepth: options.maxDepth ?? FORECAST.RF_MAX_DEPTH,
    minSamplesLeaf: options.minSamplesLeaf ?? FORECAST.RF_MIN_SAMPLES_LEAF,
    featureSubset: options.featureSubset ?? FORECAST.RF_FEATURE_SUBSET,
    seed: options.seed ?? FORECAST.RF_SEED,
  };

  const featureCount = samples[0]?.x.length ?? FEATURE_NAMES.length;
  const rng = createRng(resolved.seed);
  const trees: RegressionTree[] = [];

  for (let i = 0; i < resolved.trees; i++) {
    // Bootstrap sample (sampling with replacement).
    const bootstrap: IndexedSample[] = [];
    for (let j = 0; j < samples.length; j++) {
      bootstrap.push(samples[Math.floor(rng() * samples.length)]);
    }
    trees.push({
      root: buildTree(bootstrap, featureCount, resolved, rng, 0),
      featureCount,
    });
  }

  return { trees, options: resolved };
}

/** Prediksi Rat-a-rata semua pohon dalam Random Forest. */
export function predictRandomForest(forest: RandomForest, x: readonly number[]): number {
  if (forest.trees.length === 0) return 0;
  let total = 0;
  for (const tree of forest.trees) total += predictTree(tree.root, x);
  return total / forest.trees.length;
}

// ---------------------------------------------------------------------------
// Linear Regression sederhana (baseline pembanding)
// ---------------------------------------------------------------------------
export type LinearModel = {
  slope: number;
  intercept: number;
};

/** Regresi linear y = a + b·x dengan metode kuadrat terkecil. */
export function fitLinearRegression(points: ReadonlyArray<{ x: number; y: number }>): LinearModel {
  const n = points.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: points[0].y };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const point of points) {
    sumX += point.x;
    sumY += point.y;
    sumXY += point.x * point.y;
    sumXX += point.x * point.x;
  }
  const denominator = n * sumXX - sumX * sumX;
  if (Math.abs(denominator) < 1e-12) {
    return { slope: 0, intercept: sumY / n };
  }
  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

export function predictLinear(model: LinearModel, x: number): number {
  return model.intercept + model.slope * x;
}

// ---------------------------------------------------------------------------
// Metrik evaluasi regresi: MAE, RMSE, MAPE
// ---------------------------------------------------------------------------
export type RegressionMetrics = {
  mae: number | null;
  rmse: number | null;
  /** Mean Absolute Percentage Error dalam persen (0–100+). */
  mape: number | null;
  samples: number;
};

/**
 * Menghitung MAE, RMSE, dan MAPE dari pasangan aktual vs prediksi.
 * MAPE hanya memakai sampel dengan aktual > 0 (standar industri).
 */
export function computeRegressionMetrics(
  actual: readonly number[],
  predicted: readonly number[],
): RegressionMetrics {
  const count = Math.min(actual.length, predicted.length);
  if (count === 0) return { mae: null, rmse: null, mape: null, samples: 0 };

  let absSum = 0;
  let squaredSum = 0;
  let percentageSum = 0;
  let percentageCount = 0;

  for (let i = 0; i < count; i++) {
    const error = predicted[i] - actual[i];
    absSum += Math.abs(error);
    squaredSum += error * error;
    if (actual[i] > 0) {
      percentageSum += Math.abs(error / actual[i]);
      percentageCount += 1;
    }
  }

  return {
    mae: absSum / count,
    rmse: Math.sqrt(squaredSum / count),
    mape: percentageCount > 0 ? (percentageSum / percentageCount) * 100 : null,
    samples: count,
  };
}
