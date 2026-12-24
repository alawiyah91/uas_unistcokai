import type { PriorityLevel } from "../constants";

/** Informasi model yang dipakai saat prediksi dihasilkan. */
export type PredictionModelInfo = {
  name: string;
  /** Jumlah minggu maksimum yang dipakai WMA. */
  window: number;
  /** Bobot WMA dari data terbaru -> terlama. */
  weights: number[];
  /** Minimal minggu histori agar sebuah kombinasi toko-produk diprediksi. */
  minHistoryWeeks: number;
};

/** Hasil evaluasi akurasi model (backtest satu langkah ke depan). */
export type PredictionEvaluation = {
  method: "MAE";
  /** Nomor minggu ISO yang dijadikan holdout (minggu terakhir data histori). */
  holdoutWeekNumber: number | null;
  /** Tanggal akhir minggu holdout (ISO 8601). */
  holdoutRecordedAt: string | null;
  /** Jumlah kombinasi toko-produk yang dievaluasi. */
  samples: number;
  /** Mean Absolute Error dalam unit per minggu (2 desimal), atau null bila tanpa sampel. */
  mae: number | null;
  description: string;
};

export type PriorityCounts = Record<PriorityLevel, number>;

/** Ringkasan seluruh prediksi dalam satu snapshot (tidak terpengaruh filter). */
export type PredictionSummary = {
  totalPredictions: number;
  priorityCounts: PriorityCounts;
  totalRecommendedRestock: number;
  totalPredictedDemand: number;
  averagePredictedDemand: number | null;
  /** Jumlah kombinasi yang stok saat ini habis (0 unit). */
  outOfStockCount: number;
};

/** Satu baris prediksi restock yang siap dikonsumsi UI / API. */
export type RestockPredictionItem = {
  id: number;
  storeId: number;
  storeCode: string;
  storeName: string;
  productId: number;
  skuCode: string;
  productName: string;
  category: string;
  unitPrice: number;
  safetyStock: number;
  /** Sisa stok aktual dari catatan sales_history terakhir (unit). */
  currentStock: number;
  /** Penjualan aktual minggu terakhir (unit). */
  latestUnitsSold: number;
  /** Banyaknya minggu histori yang tersedia untuk kombinasi ini. */
  historyWeeks: number;
  predictedDemand: number;
  recommendedRestock: number;
  priorityLevel: PriorityLevel;
  /** currentStock / predictedDemand (mis. 0.08 = 8% dari prediksi). */
  stockToPredictedRatio: number | null;
  /** Realisasi penjualan minggu holdout untuk evaluasi MAE. */
  actualDemand: number | null;
  /** |prediksi backtest - aktual| untuk kombinasi ini. */
  maeError: number | null;
  generatedAt: string;
};

/** Snapshot prediksi restock (run terbaru atau run riwayat tertentu). */
export type PredictionSnapshot = {
  /** Id sesi prediksi (prediction_runs); null untuk data lama sebelum fitur riwayat. */
  runId: number | null;
  generatedAt: string | null;
  model: PredictionModelInfo;
  evaluation: PredictionEvaluation | null;
  summary: PredictionSummary;
  predictions: RestockPredictionItem[];
};

export type PredictionFilters = {
  priority?: PriorityLevel;
  storeId?: number;
  productId?: number;
  /** Bila diisi, ambil snapshot dari run riwayat tertentu (bukan yang terbaru). */
  runId?: number;
};

/** Ringkasan satu sesi prediksi untuk halaman riwayat. */
export type PredictionRunSummary = {
  id: number;
  generatedAt: string;
  triggeredByName: string | null;
  triggerSource: string;
  mae: number | null;
  holdoutWeekNumber: number | null;
  evaluationSamples: number | null;
  totalPredictions: number;
  priorityCounts: PriorityCounts;
  totalRecommendedRestock: number;
  totalPredictedDemand: number;
  outOfStockCount: number;
};
