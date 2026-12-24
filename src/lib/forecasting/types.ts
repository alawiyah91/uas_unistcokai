import type { PriorityLevel } from "../constants";

/** Informasi model yang dipakai saat prediksi dihasilkan. */
export type PredictionModelInfo = {
  /** Model utama (PRD 6.1): Random Forest Regressor deret waktu. */
  name: string;
  /** Baseline pembanding: Linear Regression per toko–SKU. */
  baselineName: string;
  /** Jumlah lag mingguan yang menjadi fitur (lag 1..n). */
  lagWeeks: number;
  /** Minimal & maksimal minggu histori yang dipakai (PRD: 8–12 minggu). */
  minHistoryWeeks: number;
  maxHistoryWeeks: number;
  /** Proporsi data uji (20% uji / 80% latih). */
  testRatio: number;
  trees: number;
  maxDepth: number;
};

/** Hasil evaluasi akurasi model pada data uji (80% latih / 20% uji). */
export type PredictionEvaluation = {
  method: string;
  modelName: string;
  baselineName: string;
  /** Nomor minggu ISO data terakhir yang menjadi acuan evaluasi. */
  holdoutWeekNumber: number | null;
  /** Tanggal akhir minggu data terakhir (ISO 8601). */
  holdoutRecordedAt: string | null;
  /** Jumlah sampel data uji (20%) yang dievaluasi. */
  samples: number;
  /** Jumlah sampel data latih (80%). */
  trainSamples: number;
  testSamples: number;
  /** Metrik Random Forest Regressor pada data uji. */
  mae: number | null;
  rmse: number | null;
  /** MAPE dalam persen. */
  mape: number | null;
  /** Metrik baseline Linear Regression pada data uji yang sama. */
  baselineMae: number | null;
  baselineRmse: number | null;
  baselineMape: number | null;
  description: string;
};

/** Satu sampel data uji untuk tabel perbandingan prediksi tepat vs meleset. */
export type EvalSampleItem = {
  id: number;
  storeId: number;
  storeCode: string;
  storeName: string;
  productId: number;
  skuCode: string;
  productName: string;
  category: string;
  targetDate: string;
  actualDemand: number;
  predictedDemand: number;
  absError: number;
  /** Galat relatif dalam persen (null bila aktual 0). */
  percentageError: number | null;
  /** "tepat" bila galat relatif <= 15% (setara target MAPE PRD), selain itu "meleset". */
  verdict: "tepat" | "meleset";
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
  /**
   * Tingkat OOS = kombinasi stok 0 unit / total kombinasi (persen, 2 desimal).
   * Target PRD: <= 5% SKU per toko.
   */
  oosRatePercent: number | null;
  /** Jumlah toko yang memiliki minimal satu produk berstatus Kritis (prioritas tinggi). */
  criticalStoreCount: number;
  /** Estimasi lost sales yang dicegah = nilai rupiah restock untuk produk Kritis & Sedang. */
  preventedLostSalesValue: number;
};

/** Satu baris prediksi restock yang siap dikonsumsi UI / API. */
export type RestockPredictionItem = {
  id: number;
  storeId: number;
  storeCode: string;
  storeName: string;
  productId: number;
  skuCode: string;
  /** Nama produk (product_name). */
  productName: string;
  /** Merek Unilever (Lifebuoy, Pepsodent, Sunsilk, Rinso, dst.). */
  brand: string | null;
  category: string;
  unitPrice: number;
  safetyStock: number;
  /** Sisa stok aktual dari catatan sales_history terakhir (unit). */
  currentStock: number;
  /** Penjualan aktual minggu terakhir (unit). */
  latestUnitsSold: number;
  /** Banyaknya minggu histori yang tersedia untuk kombinasi ini. */
  historyWeeks: number;
  /** ŷ: prediksi permintaan 7 hari ke depan (unit). */
  predictedDemand: number;
  /** Tanggal target prediksi (7 hari setelah data terakhir), YYYY-MM-DD. */
  predictedDate: string | null;
  /** max(0, ŷ + safety_stock - stok saat ini). */
  recommendedRestock: number;
  /** oos_risk_level: tinggi (Kritis) | sedang | rendah (Aman). */
  priorityLevel: PriorityLevel;
  /** Days of supply = stok saat ini / (prediksi 7 hari / 7). */
  daysOfSupply: number | null;
  /** currentStock / predictedDemand (mis. 0.08 = 8% dari prediksi). */
  stockToPredictedRatio: number | null;
  /** Realisasi penjualan minggu uji terakhir untuk kombinasi ini. */
  actualDemand: number | null;
  /** |prediksi RF - aktual| pada minggu uji terakhir untuk kombinasi ini. */
  maeError: number | null;
  generatedAt: string;
};

/** Snapshot prediksi restock (run terbaru atau run riwayat tertentu). */
export type PredictionSnapshot = {
  /** Id sesi prediksi (prediction_runs); null untuk data lama sebelum fitur riwayat. */
  runId: number | null;
  generatedAt: string | null;
  /** Tanggal target prediksi (7 hari setelah data terakhir). */
  forecastDate: string | null;
  model: PredictionModelInfo;
  evaluation: PredictionEvaluation | null;
  summary: PredictionSummary;
  predictions: RestockPredictionItem[];
  /** Sampel data uji (20%) untuk tabel evaluasi prediksi tepat vs meleset. */
  evalSamples: EvalSampleItem[];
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
  modelName: string | null;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  baselineMae: number | null;
  holdoutWeekNumber: number | null;
  evaluationSamples: number | null;
  totalPredictions: number;
  priorityCounts: PriorityCounts;
  totalRecommendedRestock: number;
  totalPredictedDemand: number;
  outOfStockCount: number;
};
