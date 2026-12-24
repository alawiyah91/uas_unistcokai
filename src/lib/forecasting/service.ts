import { logActivity, type ActivityActor } from "../activity/logger";
import {
  ALL_PRIORITY_LEVELS,
  FORECAST,
  PRIORITY_RANK,
  getDaysOfSupply,
  getPriorityLevel,
  type PriorityLevel,
} from "../constants";
import { toDateOnlyString } from "../dates";
import { roundTo } from "../math";
import { prisma } from "../prisma";
import type {
  EvalSampleItem,
  PredictionEvaluation,
  PredictionFilters,
  PredictionModelInfo,
  PredictionRunSummary,
  PredictionSnapshot,
  PredictionSummary,
  PriorityCounts,
  RestockPredictionItem,
} from "./types";
import {
  buildFeatureVector,
  computeRegressionMetrics,
  fitLinearRegression,
  predictLinear,
  predictRandomForest,
  trainRandomForest,
  type LinearModel,
  type RandomForest,
  type TrainingSample,
} from "./random-forest";
import { calculateRecommendedRestock } from "./wma";

/**
 * Layanan Fitur AI 1 — Prediksi Kebutuhan Restock (PRD 6.1).
 *
 * Alur (`generateRestockPredictions`):
 *   1. Baca seluruh sales_history (8–12 minggu terakhir per toko–produk),
 *      kelompokkan per kombinasi toko × produk (terurut lama → baru).
 *   2. Bentuk data latih deret waktu: fitur = lag 1..3 minggu penjualan +
 *      rata-rata bergerak + tren + indikator musiman (awal/akhir bulan, pekan
 *      hari raya), target = qty_sold minggu tersebut.
 *   3. Bagi data per kombinasi secara kronologis 80% latih / 20% uji.
 *   4. Latih Random Forest Regressor (model utama) atas seluruh data latih dan
 *      Linear Regression per toko–SKU (baseline pembanding).
 *   5. Evaluasi pada data uji: MAE, RMSE, MAPE untuk model & baseline; simpulkan
 *      tabel contoh prediksi tepat vs meleset (prediction_eval_samples).
 *   6. Prediksi permintaan 7 hari ke depan (ŷ) dengan fitur minggu terakhir,
 *      rekomendasi_qty = max(0, ŷ + safety_stock - stok saat ini), days of supply
 *      = stok / (ŷ/7), dan oos_risk_level:
 *        ŷ < 2 hari penjualan → tinggi (Kritis) · 2–4 hari → sedang · ≥ 4 hari → rendah (Aman).
 *   7. Simpan sebagai RUN BARU (prediction_runs) — riwayat lama tidak dihapus.
 */

export class InsufficientHistoryError extends Error {
  constructor(
    message = "Tidak ada kombinasi toko-produk dengan histori penjualan yang cukup untuk diprediksi.",
  ) {
    super(message);
    this.name = "InsufficientHistoryError";
  }
}

export type SkippedCombination = {
  storeId: number;
  storeCode: string;
  productId: number;
  skuCode: string;
  availableWeeks: number;
  reason: "insufficient_history";
};

export type GeneratePredictionsResult = {
  snapshot: PredictionSnapshot;
  runId: number;
  skipped: SkippedCombination[];
};

export type PredictionTriggerSource = "web" | "api" | "auto";

export type GeneratePredictionsOptions = {
  now?: Date;
  actor?: ActivityActor;
  source?: PredictionTriggerSource;
};

type HistoryPoint = {
  weekNumber: number;
  currentStock: number;
  unitsSold: number;
  restockOrdered: number;
  recordedAt: Date;
};

type SequenceSample = {
  x: number[];
  y: number;
  /** Indeks waktu (minggu ke-t dalam deret kombinasi) untuk baseline tren. */
  trendIndex: number;
  targetRecordedAt: Date;
};

type ComboSeries = {
  storeId: number;
  productId: number;
  storeCode: string;
  skuCode: string;
  productName: string;
  category: string;
  unitPrice: number;
  safetyStock: number;
  points: HistoryPoint[];
  train: SequenceSample[];
  test: SequenceSample[];
  baseline: LinearModel;
};

type PreparedPrediction = {
  storeId: number;
  productId: number;
  predictedDemand: number;
  recommendedRestock: number;
  priorityLevel: PriorityLevel;
  predictedDate: Date;
  daysOfSupply: number | null;
  actualDemand: number;
  maeError: number;
  outOfStock: boolean;
  unitPrice: number;
};

type EvalSampleDraft = {
  storeId: number;
  productId: number;
  targetRecordedAt: Date;
  actualDemand: number;
  predictedDemand: number;
  absError: number;
  percentageError: number | null;
};

const DAY_MS = 86_400_000;

function combinationKey(storeId: number, productId: number): string {
  return `${storeId}:${productId}`;
}

function getModelInfo(): PredictionModelInfo {
  return {
    name: FORECAST.MODEL_NAME,
    baselineName: FORECAST.BASELINE_NAME,
    lagWeeks: FORECAST.LAG_WEEKS,
    minHistoryWeeks: FORECAST.MIN_HISTORY_WEEKS,
    maxHistoryWeeks: FORECAST.MAX_HISTORY_WEEKS,
    testRatio: FORECAST.TEST_RATIO,
    trees: FORECAST.RF_TREES,
    maxDepth: FORECAST.RF_MAX_DEPTH,
  };
}

function emptyPriorityCounts(): PriorityCounts {
  return ALL_PRIORITY_LEVELS.reduce<PriorityCounts>((counts, level) => {
    counts[level] = 0;
    return counts;
  }, {} as PriorityCounts);
}

function roundOrNull(value: number | null | undefined, digits = 2): number | null {
  return value === null || value === undefined || !Number.isFinite(value)
    ? null
    : roundTo(value, digits);
}

function buildEvaluationDescription(
  modelName: string,
  baselineName: string,
  trainSamples: number,
  testSamples: number,
  metrics: { mae: number | null; rmse: number | null; mape: number | null },
  baseline: { mae: number | null; rmse: number | null; mape: number | null },
): string {
  const fmt = (value: number | null, suffix = "") =>
    value === null ? "—" : `${value.toFixed(2)}${suffix}`;
  return (
    `Evaluasi data uji 20% (${testSamples} sampel uji, ${trainSamples} sampel latih) secara kronologis ` +
    `80% latih / 20% uji. ${modelName}: MAE ${fmt(metrics.mae)} unit, RMSE ${fmt(metrics.rmse)} unit, ` +
    `MAPE ${fmt(metrics.mape, "%")} — dibandingkan baseline ${baselineName} ` +
    `(MAE ${fmt(baseline.mae)} unit, RMSE ${fmt(baseline.rmse)} unit, MAPE ${fmt(baseline.mape, "%")}). ` +
    "Semakin kecil MAE/RMSE/MAPE, semakin akurat prediksi permintaan 7 hari ke depan."
  );
}

/**
 * Menjalankan prediksi restock untuk semua kombinasi toko–produk yang memiliki
 * histori >= FORECAST.MIN_HISTORY_WEEKS. Setiap eksekusi menjadi RUN BARU.
 */
export async function generateRestockPredictions(
  options: GeneratePredictionsOptions = {},
): Promise<GeneratePredictionsResult> {
  const [stores, products, historyRows] = await Promise.all([
    prisma.store.findMany({
      where: { isActive: true },
      select: { id: true, storeCode: true },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        skuCode: true,
        name: true,
        category: true,
        unitPrice: true,
        safetyStock: true,
      },
    }),
    prisma.salesHistory.findMany({
      select: {
        storeId: true,
        productId: true,
        weekNumber: true,
        currentStock: true,
        unitsSold: true,
        restockOrdered: true,
        recordedAt: true,
      },
      orderBy: [
        { storeId: "asc" },
        { productId: "asc" },
        { recordedAt: "asc" },
      ],
    }),
  ]);

  const storeCodeById = new Map(stores.map((store) => [store.id, store.storeCode]));
  const productById = new Map(products.map((product) => [product.id, product]));

  // Kelompokkan histori per kombinasi toko–produk.
  const combinations = new Map<
    string,
    { storeId: number; productId: number; points: HistoryPoint[] }
  >();
  for (const row of historyRows) {
    const key = combinationKey(row.storeId, row.productId);
    let combination = combinations.get(key);
    if (!combination) {
      combination = { storeId: row.storeId, productId: row.productId, points: [] };
      combinations.set(key, combination);
    }
    combination.points.push({
      weekNumber: row.weekNumber,
      currentStock: row.currentStock,
      unitsSold: row.unitsSold,
      restockOrdered: row.restockOrdered,
      recordedAt: row.recordedAt,
    });
  }

  // Urutan proses deterministik: kode toko lalu SKU.
  const orderedCombinations = [...combinations.values()].sort((a, b) => {
    const storeA = storeCodeById.get(a.storeId) ?? "";
    const storeB = storeCodeById.get(b.storeId) ?? "";
    const skuA = productById.get(a.productId)?.skuCode ?? "";
    const skuB = productById.get(b.productId)?.skuCode ?? "";
    return storeA.localeCompare(storeB) || skuA.localeCompare(skuB);
  });

  const seriesList: ComboSeries[] = [];
  const skipped: SkippedCombination[] = [];

  for (const combination of orderedCombinations) {
    const product = productById.get(combination.productId);
    const storeCode = storeCodeById.get(combination.storeId);
    if (!product || !storeCode) continue;

    // Hanya 12 minggu terakhir (PRD: 8–12 minggu) yang dipakai model.
    const points = [...combination.points]
      .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())
      .slice(-FORECAST.MAX_HISTORY_WEEKS);

    if (points.length < FORECAST.MIN_HISTORY_WEEKS) {
      skipped.push({
        storeId: combination.storeId,
        storeCode,
        productId: combination.productId,
        skuCode: product.skuCode,
        availableWeeks: points.length,
        reason: "insufficient_history",
      });
      continue;
    }

    const units = points.map((point) => point.unitsSold);
    const samples: SequenceSample[] = [];

    for (let t = FORECAST.LAG_WEEKS; t < points.length; t++) {
      const lags = units.slice(t - FORECAST.LAG_WEEKS, t);
      samples.push({
        x: buildFeatureVector(lags, points[t].recordedAt, t),
        y: points[t].unitsSold,
        trendIndex: t,
        targetRecordedAt: points[t].recordedAt,
      });
    }

    if (samples.length < 2) {
      skipped.push({
        storeId: combination.storeId,
        storeCode,
        productId: combination.productId,
        skuCode: product.skuCode,
        availableWeeks: points.length,
        reason: "insufficient_history",
      });
      continue;
    }

    // Pembagian kronologis 80% latih / 20% uji.
    const testCount = Math.max(
      1,
      Math.min(samples.length - 1, Math.round(samples.length * FORECAST.TEST_RATIO)),
    );
    const train = samples.slice(0, samples.length - testCount);
    const test = samples.slice(samples.length - testCount);

    // Baseline Linear Regression per toko–SKU: y = a + b · tren minggu.
    const baseline = fitLinearRegression(
      train.map((sample) => ({ x: sample.trendIndex, y: sample.y })),
    );

    seriesList.push({
      storeId: combination.storeId,
      productId: combination.productId,
      storeCode,
      skuCode: product.skuCode,
      productName: product.name,
      category: product.category,
      unitPrice: product.unitPrice,
      safetyStock: product.safetyStock,
      points,
      train,
      test,
      baseline,
    });
  }

  if (seriesList.length === 0) {
    throw new InsufficientHistoryError(
      `Tidak ada kombinasi toko-produk dengan minimal ${FORECAST.MIN_HISTORY_WEEKS} minggu histori penjualan.`,
    );
  }

  // -------------------------------------------------------------------------
  // 1) Latih Random Forest Regressor atas SELURUH data latih (pooled).
  // -------------------------------------------------------------------------
  const trainingPool: TrainingSample[] = seriesList.flatMap((series) =>
    series.train.map((sample) => ({ x: sample.x, y: sample.y })),
  );
  const forest: RandomForest = trainRandomForest(trainingPool);

  // -------------------------------------------------------------------------
  // 2) Evaluasi pada data uji (20%) + prediksi permintaan 7 hari ke depan.
  // -------------------------------------------------------------------------
  const prepared: PreparedPrediction[] = [];
  const evalDrafts: EvalSampleDraft[] = [];
  const allActual: number[] = [];
  const allPredictedRf: number[] = [];
  const allPredictedBaseline: number[] = [];

  for (const series of seriesList) {
    const latest = series.points[series.points.length - 1];
    const lastLags = series.points
      .slice(-FORECAST.LAG_WEEKS)
      .map((point) => point.unitsSold);

    // Evaluasi model & baseline pada data uji kombinasi ini.
    const testPredictedRf = series.test.map((sample) =>
      Math.max(0, predictRandomForest(forest, sample.x)),
    );

    for (let i = 0; i < series.test.length; i++) {
      const sample = series.test[i];
      const predicted = testPredictedRf[i];
      const actual = sample.y;
      const absError = Math.abs(predicted - actual);
      const percentageError = actual > 0 ? (absError / actual) * 100 : null;

      evalDrafts.push({
        storeId: series.storeId,
        productId: series.productId,
        targetRecordedAt: sample.targetRecordedAt,
        actualDemand: actual,
        predictedDemand: roundTo(predicted, 2),
        absError: roundTo(absError, 2),
        percentageError: percentageError === null ? null : roundTo(percentageError, 2),
      });
    }

    for (let i = 0; i < series.test.length; i++) {
      const sample = series.test[i];
      allActual.push(sample.y);
      allPredictedRf.push(testPredictedRf[i]);
      allPredictedBaseline.push(
        Math.max(0, predictLinear(series.baseline, sample.trendIndex)),
      );
    }

    // Fitur minggu terakhir → prediksi 7 hari ke depan (tanggal target +7 hari).
    const predictedDate = new Date(latest.recordedAt.getTime() + 7 * DAY_MS);
    const forecastFeatures = buildFeatureVector(
      lastLags,
      predictedDate,
      series.points.length,
    );
    const rawForecast = predictRandomForest(forest, forecastFeatures);
    const predictedDemand = roundTo(Math.max(0, rawForecast), 2);

    const currentStock = latest.currentStock;
    const recommendedRestock = calculateRecommendedRestock({
      predictedDemand,
      safetyStock: series.safetyStock,
      currentStock,
    });
    const daysOfSupplyRaw = getDaysOfSupply(currentStock, predictedDemand);
    const daysOfSupply = Number.isFinite(daysOfSupplyRaw)
      ? roundTo(daysOfSupplyRaw, 2)
      : null;
    const priorityLevel = getPriorityLevel(currentStock, predictedDemand);

    // Baris uji terakhir → contoh perbandingan aktual vs prediksi per kombinasi.
    const lastTest = series.test[series.test.length - 1];
    const lastTestPredicted = testPredictedRf[testPredictedRf.length - 1];
    const maeError = roundTo(Math.abs(lastTestPredicted - lastTest.y), 2);

    prepared.push({
      storeId: series.storeId,
      productId: series.productId,
      predictedDemand,
      recommendedRestock,
      priorityLevel,
      predictedDate,
      daysOfSupply,
      actualDemand: lastTest.y,
      maeError,
      outOfStock: currentStock <= 0,
      unitPrice: series.unitPrice,
    });
  }

  // Metrik evaluasi model utama vs baseline pada data uji yang sama.
  const rfMetrics = computeRegressionMetrics(allActual, allPredictedRf);
  const baselineMetrics = computeRegressionMetrics(allActual, allPredictedBaseline);

  const mae = roundOrNull(rfMetrics.mae);
  const rmse = roundOrNull(rfMetrics.rmse);
  const mape = roundOrNull(rfMetrics.mape);
  const baselineMae = roundOrNull(baselineMetrics.mae);
  const baselineRmse = roundOrNull(baselineMetrics.rmse);
  const baselineMape = roundOrNull(baselineMetrics.mape);

  const generatedAt = options.now ?? new Date();
  const actor = options.actor;
  const triggerSource: PredictionTriggerSource =
    options.source ?? (actor?.userId ? "web" : "api");

  const priorityCounts = emptyPriorityCounts();
  let totalRecommendedRestock = 0;
  let totalPredictedDemand = 0;
  let outOfStockCount = 0;

  for (const prediction of prepared) {
    priorityCounts[prediction.priorityLevel] += 1;
    totalRecommendedRestock += prediction.recommendedRestock;
    totalPredictedDemand += prediction.predictedDemand;
    if (prediction.outOfStock) outOfStockCount += 1;
  }

  const totalRecommended = roundTo(totalRecommendedRestock, 2);
  const latestWeekNumber =
    seriesList[0]?.points[seriesList[0].points.length - 1]?.weekNumber ?? null;

  // Simpan sebagai RUN BARU dalam satu transaksi. Riwayat lama tetap utuh.
  const runId = await prisma.$transaction(async (tx) => {
    const run = await tx.predictionRun.create({
      data: {
        generatedAt,
        triggeredBy: actor?.userId ?? null,
        triggeredByName: actor?.userName ?? null,
        triggerSource,
        modelName: FORECAST.MODEL_NAME,
        mae,
        rmse,
        mape,
        baselineMae,
        baselineRmse,
        baselineMape,
        trainSamples: trainingPool.length,
        testSamples: allActual.length,
        holdoutWeekNumber: latestWeekNumber,
        evaluationSamples: allActual.length,
        totalPredictions: prepared.length,
        priorityTinggi: priorityCounts.tinggi,
        prioritySedang: priorityCounts.sedang,
        priorityRendah: priorityCounts.rendah,
        totalRecommendedRestock: totalRecommended,
        totalPredictedDemand: roundTo(totalPredictedDemand, 2),
        outOfStockCount,
      },
      select: { id: true },
    });

    await tx.restockPrediction.createMany({
      data: prepared.map((prediction) => ({
        runId: run.id,
        storeId: prediction.storeId,
        productId: prediction.productId,
        predictedDemand: prediction.predictedDemand,
        recommendedRestock: prediction.recommendedRestock,
        priorityLevel: prediction.priorityLevel,
        predictedDate: prediction.predictedDate,
        daysOfSupply: prediction.daysOfSupply,
        actualDemand: prediction.actualDemand,
        maeError: prediction.maeError,
        generatedAt,
      })),
    });

    await tx.predictionEvalSample.createMany({
      data: evalDrafts.map((sample) => ({
        runId: run.id,
        storeId: sample.storeId,
        productId: sample.productId,
        targetRecordedAt: sample.targetRecordedAt,
        actualDemand: sample.actualDemand,
        predictedDemand: sample.predictedDemand,
        absError: sample.absError,
        percentageError: sample.percentageError,
      })),
    });

    await logActivity(tx, {
      actor,
      action: "prediction.generate",
      entityType: "prediction_run",
      entityId: run.id,
      summary:
        `Prediksi restock #${run.id} ${triggerSource === "auto" ? "otomatis dijalankan setelah kunjungan Sales" : "dijalankan"}: ` +
        `${prepared.length} kombinasi · ${FORECAST.MODEL_NAME} MAE ${mae ?? "—"} / RMSE ${rmse ?? "—"} / MAPE ${mape ?? "—"}% ` +
        `(baseline ${FORECAST.BASELINE_NAME} MAE ${baselineMae ?? "—"}) · risiko Kritis ${priorityCounts.tinggi} / Sedang ${priorityCounts.sedang} / Aman ${priorityCounts.rendah}`,
      metadata: {
        runId: run.id,
        triggerSource,
        generatedAt: generatedAt.toISOString(),
        modelName: FORECAST.MODEL_NAME,
        mae,
        rmse,
        mape,
        baselineMae,
        baselineRmse,
        baselineMape,
        trainSamples: trainingPool.length,
        testSamples: allActual.length,
        holdoutWeekNumber: latestWeekNumber,
        priorityCounts,
        totalRecommendedRestock: totalRecommended,
        totalPredictedDemand: roundTo(totalPredictedDemand, 2),
        outOfStockCount,
      },
    });

    return run.id;
  });

  const snapshot = await getLatestPredictionSnapshot();

  return { snapshot, runId, skipped };
}

/**
 * Membaca snapshot prediksi restock terbaru (atau run riwayat tertentu) dari database.
 */
export async function getLatestPredictionSnapshot(
  filters: PredictionFilters = {},
): Promise<PredictionSnapshot> {
  const selectedRun =
    filters.runId !== undefined
      ? await prisma.predictionRun.findUnique({ where: { id: filters.runId } })
      : await prisma.predictionRun.findFirst({ orderBy: { id: "desc" } });

  const legacyLatest =
    !selectedRun && filters.runId === undefined
      ? await prisma.restockPrediction.findFirst({
          orderBy: { generatedAt: "desc" },
          select: { generatedAt: true },
        })
      : null;

  const [rows, historyRows, evalRows, storeRows, productRows] = await Promise.all([
    prisma.restockPrediction.findMany({
      where: selectedRun
        ? { runId: selectedRun.id }
        : legacyLatest
          ? { runId: null, generatedAt: legacyLatest.generatedAt }
          : { id: -1 },
      include: {
        store: { select: { storeCode: true, name: true } },
        product: {
          select: {
            skuCode: true,
            name: true,
            brand: true,
            category: true,
            unitPrice: true,
            safetyStock: true,
          },
        },
      },
      orderBy: [{ id: "asc" }],
    }),
    prisma.salesHistory.findMany({
      select: {
        storeId: true,
        productId: true,
        weekNumber: true,
        currentStock: true,
        unitsSold: true,
        recordedAt: true,
      },
      orderBy: [{ storeId: "asc" }, { productId: "asc" }, { recordedAt: "asc" }],
    }),
    selectedRun
      ? prisma.predictionEvalSample.findMany({
          where: { runId: selectedRun.id },
          orderBy: [{ absError: "asc" }, { id: "asc" }],
          take: 2000,
        })
      : Promise.resolve([]),
    prisma.store.findMany({ select: { id: true, storeCode: true, name: true } }),
    prisma.product.findMany({ select: { id: true, skuCode: true, name: true, category: true } }),
  ]);

  const storeById = new Map(storeRows.map((store) => [store.id, store]));
  const productInfoById = new Map(productRows.map((product) => [product.id, product]));

  const latestHistoryByCombination = new Map<
    string,
    { weekNumber: number; currentStock: number; unitsSold: number; recordedAt: Date }
  >();
  const historyWeeksByCombination = new Map<string, number>();
  let holdoutRecordedAt: Date | null = null;
  let holdoutWeekNumber: number | null = null;

  for (const row of historyRows) {
    const key = combinationKey(row.storeId, row.productId);
    latestHistoryByCombination.set(key, {
      weekNumber: row.weekNumber,
      currentStock: row.currentStock,
      unitsSold: row.unitsSold,
      recordedAt: row.recordedAt,
    });
    historyWeeksByCombination.set(
      key,
      (historyWeeksByCombination.get(key) ?? 0) + 1,
    );
    if (!holdoutRecordedAt || row.recordedAt.getTime() > holdoutRecordedAt.getTime()) {
      holdoutRecordedAt = row.recordedAt;
      holdoutWeekNumber = row.weekNumber;
    }
  }

  if (rows.length === 0) {
    return {
      runId: selectedRun?.id ?? filters.runId ?? null,
      generatedAt: null,
      forecastDate: null,
      model: getModelInfo(),
      evaluation: null,
      summary: {
        totalPredictions: 0,
        priorityCounts: emptyPriorityCounts(),
        totalRecommendedRestock: 0,
        totalPredictedDemand: 0,
        averagePredictedDemand: null,
        outOfStockCount: 0,
        oosRatePercent: null,
        criticalStoreCount: 0,
        preventedLostSalesValue: 0,
      },
      predictions: [],
      evalSamples: [],
    };
  }

  const generatedAt =
    selectedRun?.generatedAt ?? legacyLatest?.generatedAt ?? rows[0].generatedAt;

  const allItems: RestockPredictionItem[] = rows.map((row) => {
    const key = combinationKey(row.storeId, row.productId);
    const latestHistory = latestHistoryByCombination.get(key);
    const currentStock = latestHistory?.currentStock ?? 0;
    const predictedDemand = row.predictedDemand;
    const daysOfSupplyRaw = getDaysOfSupply(currentStock, predictedDemand);

    return {
      id: row.id,
      storeId: row.storeId,
      storeCode: row.store.storeCode,
      storeName: row.store.name,
      productId: row.productId,
      skuCode: row.product.skuCode,
      productName: row.product.name,
      brand: row.product.brand,
      category: row.product.category,
      unitPrice: row.product.unitPrice,
      safetyStock: row.product.safetyStock,
      currentStock,
      latestUnitsSold: latestHistory?.unitsSold ?? 0,
      historyWeeks: historyWeeksByCombination.get(key) ?? 0,
      predictedDemand,
      predictedDate: row.predictedDate ? toDateOnlyString(row.predictedDate) : null,
      recommendedRestock: row.recommendedRestock,
      priorityLevel: row.priorityLevel as PriorityLevel,
      daysOfSupply:
        row.daysOfSupply ??
        (Number.isFinite(daysOfSupplyRaw) ? roundTo(daysOfSupplyRaw, 2) : null),
      stockToPredictedRatio:
        predictedDemand > 0 ? roundTo(currentStock / predictedDemand, 2) : null,
      actualDemand: row.actualDemand,
      maeError: row.maeError,
      generatedAt: row.generatedAt.toISOString(),
    };
  });

  // Urutkan: risiko paling mendesak, rekomendasi terbesar, lalu kode toko & SKU.
  allItems.sort(
    (a, b) =>
      (PRIORITY_RANK[a.priorityLevel] ?? 99) - (PRIORITY_RANK[b.priorityLevel] ?? 99) ||
      b.recommendedRestock - a.recommendedRestock ||
      a.storeCode.localeCompare(b.storeCode) ||
      a.skuCode.localeCompare(b.skuCode),
  );

  // Ringkasan snapshot (seluruh kombinasi).
  const priorityCounts = emptyPriorityCounts();
  let totalRecommendedRestock = 0;
  let totalPredictedDemand = 0;
  let outOfStockCount = 0;
  const criticalStoreIds = new Set<number>();
  let preventedLostSalesValue = 0;

  for (const item of allItems) {
    priorityCounts[item.priorityLevel] += 1;
    totalRecommendedRestock += item.recommendedRestock;
    totalPredictedDemand += item.predictedDemand;
    if (item.currentStock <= 0) outOfStockCount += 1;
    if (item.priorityLevel === "tinggi") criticalStoreIds.add(item.storeId);
    if (item.priorityLevel !== "rendah") {
      preventedLostSalesValue += item.recommendedRestock * item.unitPrice;
    }
  }

  const summary: PredictionSummary = {
    totalPredictions: allItems.length,
    priorityCounts,
    totalRecommendedRestock: roundTo(totalRecommendedRestock, 2),
    totalPredictedDemand: roundTo(totalPredictedDemand, 2),
    averagePredictedDemand:
      allItems.length > 0 ? roundTo(totalPredictedDemand / allItems.length, 2) : null,
    outOfStockCount,
    oosRatePercent:
      allItems.length > 0 ? roundTo((outOfStockCount / allItems.length) * 100, 2) : null,
    criticalStoreCount: criticalStoreIds.size,
    preventedLostSalesValue: Math.round(preventedLostSalesValue),
  };

  // Evaluasi model: dari prediction_runs (run terpilih) atau fallback data lama.
  const model = getModelInfo();
  let evaluation: PredictionEvaluation | null = null;

  if (selectedRun) {
    const metrics = {
      mae: selectedRun.mae,
      rmse: selectedRun.rmse,
      mape: selectedRun.mape,
    };
    const baseline = {
      mae: selectedRun.baselineMae,
      rmse: selectedRun.baselineRmse,
      mape: selectedRun.baselineMape,
    };
    evaluation = {
      method: "MAE • RMSE • MAPE (data uji 20%)",
      modelName: selectedRun.modelName ?? model.name,
      baselineName: model.baselineName,
      holdoutWeekNumber: selectedRun.holdoutWeekNumber ?? holdoutWeekNumber,
      holdoutRecordedAt: holdoutRecordedAt?.toISOString() ?? null,
      samples: selectedRun.testSamples ?? selectedRun.evaluationSamples ?? 0,
      trainSamples: selectedRun.trainSamples ?? 0,
      testSamples: selectedRun.testSamples ?? selectedRun.evaluationSamples ?? 0,
      mae: metrics.mae,
      rmse: metrics.rmse,
      mape: metrics.mape,
      baselineMae: baseline.mae,
      baselineRmse: baseline.rmse,
      baselineMape: baseline.mape,
      description: buildEvaluationDescription(
        selectedRun.modelName ?? model.name,
        model.baselineName,
        selectedRun.trainSamples ?? 0,
        selectedRun.testSamples ?? selectedRun.evaluationSamples ?? 0,
        metrics,
        baseline,
      ),
    };
  } else if (legacyLatest) {
    const holdoutKey = holdoutRecordedAt?.getTime();
    const legacyErrors = rows
      .filter((row) => {
        const latest = latestHistoryByCombination.get(
          combinationKey(row.storeId, row.productId),
        );
        return latest && latest.recordedAt.getTime() === holdoutKey && row.maeError !== null;
      })
      .map((row) => row.maeError as number);
    const legacyMetrics = computeRegressionMetrics(legacyErrors, legacyErrors.map(() => 0));
    evaluation = {
      method: "MAE",
      modelName: "Weighted Moving Average (data lama)",
      baselineName: model.baselineName,
      holdoutWeekNumber,
      holdoutRecordedAt: holdoutRecordedAt?.toISOString() ?? null,
      samples: legacyErrors.length,
      trainSamples: 0,
      testSamples: legacyErrors.length,
      mae: roundOrNull(legacyMetrics.mae),
      rmse: null,
      mape: null,
      baselineMae: null,
      baselineRmse: null,
      baselineMape: null,
      description:
        "Snapshot lama sebelum model Random Forest Regressor diterapkan. Jalankan ulang prediksi untuk evaluasi MAE/RMSE/MAPE.",
    };
  }

  // Sampel data uji (20%) untuk tabel evaluasi prediksi tepat vs meleset.
  const evalSamples: EvalSampleItem[] = evalRows
    .map((sample) => {
      const store = storeById.get(sample.storeId);
      const product = productInfoById.get(sample.productId);
      if (!store || !product) return null;
      const verdict: EvalSampleItem["verdict"] =
        sample.percentageError !== null && sample.percentageError <= 15 ? "tepat" : "meleset";
      return {
        id: sample.id,
        storeId: sample.storeId,
        storeCode: store.storeCode,
        storeName: store.name,
        productId: sample.productId,
        skuCode: product.skuCode,
        productName: product.name,
        category: product.category,
        targetDate: toDateOnlyString(sample.targetRecordedAt),
        actualDemand: sample.actualDemand,
        predictedDemand: sample.predictedDemand,
        absError: sample.absError,
        percentageError: sample.percentageError,
        verdict,
      };
    })
    .filter((sample): sample is EvalSampleItem => sample !== null);

  const predictions = allItems.filter(
    (item) =>
      (filters.priority === undefined || item.priorityLevel === filters.priority) &&
      (filters.storeId === undefined || item.storeId === filters.storeId) &&
      (filters.productId === undefined || item.productId === filters.productId),
  );

  const forecastDate =
    allItems.find((item) => item.predictedDate !== null)?.predictedDate ?? null;

  return {
    runId: selectedRun?.id ?? null,
    generatedAt: generatedAt.toISOString(),
    forecastDate,
    model,
    evaluation,
    summary,
    predictions,
    evalSamples,
  };
}

/** Riwayat sesi prediksi restock (terbaru lebih dulu) untuk halaman riwayat Admin. */
export async function listPredictionRuns(limit = 25): Promise<PredictionRunSummary[]> {
  const runs = await prisma.predictionRun.findMany({
    orderBy: { id: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
  });

  return runs.map((run) => ({
    id: run.id,
    generatedAt: run.generatedAt.toISOString(),
    triggeredByName: run.triggeredByName,
    triggerSource: run.triggerSource,
    modelName: run.modelName,
    mae: run.mae,
    rmse: run.rmse,
    mape: run.mape,
    baselineMae: run.baselineMae,
    holdoutWeekNumber: run.holdoutWeekNumber,
    evaluationSamples: run.evaluationSamples,
    totalPredictions: run.totalPredictions,
    priorityCounts: {
      tinggi: run.priorityTinggi,
      sedang: run.prioritySedang,
      rendah: run.priorityRendah,
    },
    totalRecommendedRestock: run.totalRecommendedRestock,
    totalPredictedDemand: run.totalPredictedDemand,
    outOfStockCount: run.outOfStockCount,
  }));
}
