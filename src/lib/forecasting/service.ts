import { logActivity, type ActivityActor } from "../activity/logger";
import {
  ALL_PRIORITY_LEVELS,
  FORECAST,
  PRIORITY_RANK,
  getPriorityLevel,
  type PriorityLevel,
} from "../constants";
import { prisma } from "../prisma";
import type {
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
  backtestLastWeek,
  calculateRecommendedRestock,
  meanAbsoluteError,
  roundTo,
  weightedMovingAverage,
} from "./wma";

/**
 * Layanan Fitur AI 1 — Prediksi Kebutuhan Restock.
 *
 * Alur (`generateRestockPredictions`):
 *   1. Baca seluruh sales_history, kelompokkan per kombinasi toko-produk
 *      (terurut lama -> baru berdasarkan recorded_at).
 *   2. Prediksi permintaan minggu depan dengan Weighted Moving Average atas
 *      maksimal 8 minggu terakhir (bobot 8 untuk minggu terbaru s.d. 1).
 *   3. Backtest untuk MAE: prediksi WMA untuk minggu terakhir dihitung hanya
 *      dari minggu-minggu sebelumnya, lalu dibandingkan dengan penjualan aktual
 *      minggu terakhir. Galat absolut tiap kombinasi disimpan di `mae_error`.
 *   4. rekomendasi_restock = max(0, (predicted_demand + safety_stock) - current_stock)
 *      dan priority_level dari rasio stok saat ini terhadap prediksi.
 *   5. Simpan sebagai snapshot terbaru di tabel restock_predictions (hapus
 *      snapshot lama + insert baru dalam satu transaksi).
 */

/** Galat domain: data histori belum cukup untuk menjalankan prediksi. */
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
  /** Snapshot run yang baru saja dibuat. */
  snapshot: PredictionSnapshot;
  /** Id sesi prediksi (prediction_runs) yang baru dibuat. */
  runId: number;
  skipped: SkippedCombination[];
};

export type PredictionTriggerSource = "web" | "api" | "auto";

export type GeneratePredictionsOptions = {
  now?: Date;
  /** Pelaku yang memicu prediksi (user sesi atau API Admin) untuk jejak audit. */
  actor?: ActivityActor;
  /**
   * Asal pemicu: "web" (tombol dashboard), "api" (API key), atau "auto"
   * (otomatis setelah Sales memperbarui stok aktual di kunjungan).
   * Default: "web" bila ada user sesi, selain itu "api".
   */
  source?: PredictionTriggerSource;
};

type HistoryPoint = {
  weekNumber: number;
  currentStock: number;
  unitsSold: number;
  recordedAt: Date;
};

type PreparedPrediction = {
  storeId: number;
  productId: number;
  predictedDemand: number;
  recommendedRestock: number;
  priorityLevel: PriorityLevel;
  actualDemand: number;
  maeError: number;
  holdoutWeekNumber: number;
  holdoutRecordedAt: Date;
  outOfStock: boolean;
};

function combinationKey(storeId: number, productId: number): string {
  return `${storeId}:${productId}`;
}

function getModelInfo(): PredictionModelInfo {
  return {
    name: "Weighted Moving Average (WMA)",
    window: FORECAST.WMA_WINDOW,
    weights: [...FORECAST.WMA_WEIGHTS],
    minHistoryWeeks: FORECAST.MIN_HISTORY_WEEKS,
  };
}

function emptyPriorityCounts(): PriorityCounts {
  return ALL_PRIORITY_LEVELS.reduce<PriorityCounts>((counts, level) => {
    counts[level] = 0;
    return counts;
  }, {} as PriorityCounts);
}

function buildEvaluationDescription(holdoutWeekNumber: number | null): string {
  const weekLabel = holdoutWeekNumber
    ? `minggu terakhir data (minggu ISO ${holdoutWeekNumber})`
    : "minggu terakhir data";

  return (
    `Backtest satu langkah ke depan: prediksi WMA untuk ${weekLabel} dihitung ` +
    "hanya dari minggu-minggu sebelumnya, lalu dibandingkan dengan penjualan aktual " +
    "minggu tersebut. MAE = rata-rata |prediksi - aktual| dalam unit per minggu."
  );
}

/**
 * Menjalankan prediksi restock untuk semua kombinasi toko-produk yang memiliki
 * histori >= FORECAST.MIN_HISTORY_WEEKS.
 *
 * Setiap eksekusi dibuat sebagai RUN BARU di `prediction_runs` dan baris
 * prediksinya ditautkan lewat `restock_predictions.run_id`. Riwayat prediksi
 * sebelumnya TIDAK dihapus, sehingga dapat ditelusuri kapan pun.
 */
export async function generateRestockPredictions(
  options: GeneratePredictionsOptions = {},
): Promise<GeneratePredictionsResult> {
  const [stores, products, historyRows] = await Promise.all([
    prisma.store.findMany({ select: { id: true, storeCode: true } }),
    prisma.product.findMany({
      select: { id: true, skuCode: true, safetyStock: true },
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
      orderBy: [
        { storeId: "asc" },
        { productId: "asc" },
        { recordedAt: "asc" },
      ],
    }),
  ]);

  const storeCodeById = new Map(stores.map((store) => [store.id, store.storeCode]));
  const productById = new Map(products.map((product) => [product.id, product]));

  // Kelompokkan histori per kombinasi toko-produk.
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

  const prepared: PreparedPrediction[] = [];
  const skipped: SkippedCombination[] = [];

  for (const combination of orderedCombinations) {
    const product = productById.get(combination.productId);
    const storeCode = storeCodeById.get(combination.storeId);

    if (!product || !storeCode) continue;

    const points = [...combination.points].sort(
      (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
    );

    const skipCombination = (availableWeeks: number) => {
      skipped.push({
        storeId: combination.storeId,
        storeCode,
        productId: combination.productId,
        skuCode: product.skuCode,
        availableWeeks,
        reason: "insufficient_history",
      });
    };

    if (points.length < FORECAST.MIN_HISTORY_WEEKS) {
      skipCombination(points.length);
      continue;
    }

    const unitsSoldOldestFirst = points.map((point) => point.unitsSold);
    const latest = points[points.length - 1];

    const rawForecast = weightedMovingAverage(unitsSoldOldestFirst);
    const backtest = backtestLastWeek(unitsSoldOldestFirst);

    if (rawForecast === null || backtest === null) {
      skipCombination(points.length);
      continue;
    }

    // Prediksi permintaan minggu depan (2 desimal).
    const predictedDemand = roundTo(rawForecast, 2);

    // Evaluasi MAE: prediksi backtest vs aktual minggu holdout (2 desimal).
    const backtestPredicted = roundTo(backtest.predicted, 2);
    const maeError = roundTo(Math.abs(backtestPredicted - backtest.actual), 2);

    const recommendedRestock = calculateRecommendedRestock({
      predictedDemand,
      safetyStock: product.safetyStock,
      currentStock: latest.currentStock,
    });

    const priorityLevel = getPriorityLevel(latest.currentStock, predictedDemand);

    prepared.push({
      storeId: combination.storeId,
      productId: combination.productId,
      predictedDemand,
      recommendedRestock,
      priorityLevel,
      actualDemand: backtest.actual,
      maeError,
      holdoutWeekNumber: latest.weekNumber,
      holdoutRecordedAt: latest.recordedAt,
      outOfStock: latest.currentStock <= 0,
    });
  }

  if (prepared.length === 0) {
    throw new InsufficientHistoryError(
      `Tidak ada kombinasi toko-produk dengan minimal ${FORECAST.MIN_HISTORY_WEEKS} minggu histori penjualan.`,
    );
  }

  const generatedAt = options.now ?? new Date();
  const actor = options.actor;
  const triggerSource: PredictionTriggerSource =
    options.source ?? (actor?.userId ? "web" : "api");

  // Ringkasan & evaluasi MAE dihitung lebih dulu agar ikut tersimpan di prediction_runs.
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

  const holdoutTime = Math.max(
    ...prepared.map((prediction) => prediction.holdoutRecordedAt.getTime()),
  );
  const holdoutPrediction = prepared.find(
    (prediction) => prediction.holdoutRecordedAt.getTime() === holdoutTime,
  );
  const holdoutErrors = prepared
    .filter((prediction) => prediction.holdoutRecordedAt.getTime() === holdoutTime)
    .map((prediction) => prediction.maeError);
  const rawMae = meanAbsoluteError(holdoutErrors);
  const mae = rawMae === null ? null : roundTo(rawMae, 2);

  const totalRecommended = roundTo(totalRecommendedRestock, 2);

  // Simpan sebagai RUN BARU dalam satu transaksi.
  // Riwayat prediksi sebelumnya tetap utuh di database (tidak ada deleteMany).
  const runId = await prisma.$transaction(async (tx) => {
    const run = await tx.predictionRun.create({
      data: {
        generatedAt,
        triggeredBy: actor?.userId ?? null,
        triggeredByName: actor?.userName ?? null,
        triggerSource,
        mae,
        holdoutWeekNumber: holdoutPrediction?.holdoutWeekNumber ?? null,
        evaluationSamples: holdoutErrors.length,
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
        actualDemand: prediction.actualDemand,
        maeError: prediction.maeError,
        generatedAt,
      })),
    });

    await logActivity(tx, {
      actor,
      action: "prediction.generate",
      entityType: "prediction_run",
      entityId: run.id,
      summary: `Prediksi restock #${run.id} ${triggerSource === "auto" ? "otomatis dijalankan setelah kunjungan Sales" : "dijalankan"}: ${prepared.length} kombinasi · MAE ${mae === null ? "—" : mae.toFixed(2)} unit/minggu · prioritas ${priorityCounts.tinggi} tinggi / ${priorityCounts.sedang} sedang / ${priorityCounts.rendah} rendah`,
      metadata: {
        runId: run.id,
        triggerSource,
        generatedAt: generatedAt.toISOString(),
        mae,
        holdoutWeekNumber: holdoutPrediction?.holdoutWeekNumber ?? null,
        samples: holdoutErrors.length,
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
 * Membaca snapshot prediksi restock terbaru dari database.
 *
 * Catatan: tabel restock_predictions menyimpan satu snapshot (hasil generate
 * terakhir). Stok saat ini & penjualan aktual minggu terakhir diambil dari
 * catatan sales_history terbaru tiap kombinasi.
 *
 * `summary` dan `evaluation` selalu dihitung atas seluruh snapshot; filter
 * (`priority`, `storeId`, `productId`) hanya menyaring daftar `predictions`.
 */
export async function getLatestPredictionSnapshot(
  filters: PredictionFilters = {},
): Promise<PredictionSnapshot> {
  // Pilih run: runId tertentu (riwayat) atau run terbaru. Bila prediction_runs
  // masih kosong (database lama sebelum fitur riwayat), pakai snapshot lama
  // (run_id null) dengan generated_at terakhir.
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

  const [rows, historyRows] = await Promise.all([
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
  ]);

  // Ambil catatan histori terbaru + jumlah minggu per kombinasi toko-produk.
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
      model: getModelInfo(),
      evaluation: null,
      summary: {
        totalPredictions: 0,
        priorityCounts: emptyPriorityCounts(),
        totalRecommendedRestock: 0,
        totalPredictedDemand: 0,
        averagePredictedDemand: null,
        outOfStockCount: 0,
      },
      predictions: [],
    };
  }

  const generatedAt =
    selectedRun?.generatedAt ?? legacyLatest?.generatedAt ?? rows[0].generatedAt;

  const allItems: RestockPredictionItem[] = rows.map((row) => {
    const key = combinationKey(row.storeId, row.productId);
    const latestHistory = latestHistoryByCombination.get(key);
    const currentStock = latestHistory?.currentStock ?? 0;
    const predictedDemand = row.predictedDemand;

    return {
      id: row.id,
      storeId: row.storeId,
      storeCode: row.store.storeCode,
      storeName: row.store.name,
      productId: row.productId,
      skuCode: row.product.skuCode,
      productName: row.product.name,
      category: row.product.category,
      unitPrice: row.product.unitPrice,
      safetyStock: row.product.safetyStock,
      currentStock,
      latestUnitsSold: latestHistory?.unitsSold ?? 0,
      historyWeeks: historyWeeksByCombination.get(key) ?? 0,
      predictedDemand,
      recommendedRestock: row.recommendedRestock,
      priorityLevel: row.priorityLevel as PriorityLevel,
      stockToPredictedRatio:
        predictedDemand > 0 ? roundTo(currentStock / predictedDemand, 2) : null,
      actualDemand: row.actualDemand,
      maeError: row.maeError,
      generatedAt: row.generatedAt.toISOString(),
    };
  });

  // Urutkan: prioritas paling mendesak, rekomendasi terbesar, lalu kode toko & SKU.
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

  for (const item of allItems) {
    priorityCounts[item.priorityLevel] += 1;
    totalRecommendedRestock += item.recommendedRestock;
    totalPredictedDemand += item.predictedDemand;
    if (item.currentStock <= 0) outOfStockCount += 1;
  }

  const summary: PredictionSummary = {
    totalPredictions: allItems.length,
    priorityCounts,
    totalRecommendedRestock: roundTo(totalRecommendedRestock, 2),
    totalPredictedDemand: roundTo(totalPredictedDemand, 2),
    averagePredictedDemand:
      allItems.length > 0
        ? roundTo(totalPredictedDemand / allItems.length, 2)
        : null,
    outOfStockCount,
  };

  // Evaluasi MAE: hanya kombinasi yang minggu terakhirnya = minggu holdout.
  const holdoutKey = holdoutRecordedAt?.getTime();
  const holdoutErrors: number[] = [];

  if (holdoutKey !== undefined) {
    for (const row of rows) {
      const latestHistory = latestHistoryByCombination.get(
        combinationKey(row.storeId, row.productId),
      );
      if (
        latestHistory &&
        latestHistory.recordedAt.getTime() === holdoutKey &&
        row.maeError !== null
      ) {
        holdoutErrors.push(row.maeError);
      }
    }
  }

  const rawMae = meanAbsoluteError(holdoutErrors);
  const evaluation: PredictionEvaluation = {
    method: "MAE",
    holdoutWeekNumber,
    holdoutRecordedAt: holdoutRecordedAt?.toISOString() ?? null,
    samples: holdoutErrors.length,
    mae: rawMae === null ? null : roundTo(rawMae, 2),
    description: buildEvaluationDescription(holdoutWeekNumber),
  };

  const predictions = allItems.filter(
    (item) =>
      (filters.priority === undefined || item.priorityLevel === filters.priority) &&
      (filters.storeId === undefined || item.storeId === filters.storeId) &&
      (filters.productId === undefined || item.productId === filters.productId),
  );

  return {
    runId: selectedRun?.id ?? null,
    generatedAt: generatedAt.toISOString(),
    model: getModelInfo(),
    evaluation,
    summary,
    predictions,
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
    mae: run.mae,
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
