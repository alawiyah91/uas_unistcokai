/**
 * Konstanta domain UniStock AI.
 *
 * SQLite tidak memiliki tipe ENUM, sehingga nilai-nilai "enum" dari PRD
 * didefinisikan di sini sebagai satu sumber kebenaran (single source of truth)
 * untuk validasi, label UI, dan logika bisnis.
 */

export const APP_NAME = "UniStock AI";
export const APP_DESCRIPTION =
  "Sistem Prediksi Restock & Optimasi Rute Kunjungan Sales Unilever Indonesia — General Trade";

// ---------------------------------------------------------------------------
// Peran pengguna (users.role)
// ---------------------------------------------------------------------------
export const ROLES = {
  ADMIN: "admin",
  SALES: "sales",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ALL_ROLES: Role[] = [ROLES.ADMIN, ROLES.SALES];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin / Supervisor Distribusi",
  sales: "Sales Lapangan",
};

export function isRole(value: string): value is Role {
  return (ALL_ROLES as string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Tingkat prioritas restock (restock_predictions.priority_level)
// ---------------------------------------------------------------------------
export const PRIORITY_LEVELS = {
  HIGH: "tinggi",
  MEDIUM: "sedang",
  LOW: "rendah",
} as const;

export type PriorityLevel =
  (typeof PRIORITY_LEVELS)[keyof typeof PRIORITY_LEVELS];

export const ALL_PRIORITY_LEVELS: PriorityLevel[] = [
  PRIORITY_LEVELS.HIGH,
  PRIORITY_LEVELS.MEDIUM,
  PRIORITY_LEVELS.LOW,
];

/** Label risiko OOS sesuai PRD: tinggi = Kritis, sedang = Sedang, rendah = Aman. */
export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  tinggi: "Kritis",
  sedang: "Sedang",
  rendah: "Aman",
};

/** Urutan tampilan prioritas (semakin kecil = semakin mendesak). */
export const PRIORITY_RANK: Record<PriorityLevel, number> = {
  tinggi: 0,
  sedang: 1,
  rendah: 2,
};

export function isPriorityLevel(value: string): value is PriorityLevel {
  return (ALL_PRIORITY_LEVELS as string[]).includes(value);
}

/**
 * Ambang risiko OOS berdasarkan DAYS OF SUPPLY — stok saat ini dibagi rata-rata
 * penjualan harian (prediksi 7 hari / 7) — sesuai PRD 6.1:
 *   stok < 2 hari penjualan   -> tinggi / Kritis
 *   2–4 hari penjualan        -> sedang
 *   >= 4 hari penjualan       -> rendah / Aman
 */
export const PRIORITY_THRESHOLDS = {
  CRITICAL_DAYS: 2,
  WARNING_DAYS: 4,
} as const;

/** Days of supply: berapa hari stok saat ini mampu menutup prediksi permintaan. */
export function getDaysOfSupply(
  currentStock: number,
  predictedDemand: number,
): number {
  const dailyDemand = predictedDemand / 7;
  if (!(dailyDemand > 0)) return currentStock > 0 ? Infinity : 0;
  return currentStock / dailyDemand;
}

/** Menentukan risiko OOS (Kritis/Sedang/Aman) dari stok saat ini & prediksi 7 hari. */
export function getPriorityLevel(
  currentStock: number,
  predictedDemand: number,
): PriorityLevel {
  const daysOfSupply = getDaysOfSupply(currentStock, predictedDemand);

  if (daysOfSupply < PRIORITY_THRESHOLDS.CRITICAL_DAYS) return PRIORITY_LEVELS.HIGH;
  if (daysOfSupply < PRIORITY_THRESHOLDS.WARNING_DAYS) return PRIORITY_LEVELS.MEDIUM;
  return PRIORITY_LEVELS.LOW;
}

// ---------------------------------------------------------------------------
// Status kunjungan per perhentian (visit_route_stops.status)
// ---------------------------------------------------------------------------
export const STOP_STATUSES = {
  PENDING: "pending",
  DONE: "done",
  POSTPONED: "postponed",
} as const;

export type StopStatus = (typeof STOP_STATUSES)[keyof typeof STOP_STATUSES];

export const STOP_STATUS_LABELS: Record<StopStatus, string> = {
  pending: "Belum Dikunjungi",
  done: "Selesai",
  postponed: "Tertunda",
};

export function isStopStatus(value: string): value is StopStatus {
  return value === "pending" || value === "done" || value === "postponed";
}

// ---------------------------------------------------------------------------
// Status rute kunjungan (visit_routes.status)
// ---------------------------------------------------------------------------
export const ROUTE_STATUSES = {
  PLANNED: "planned",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  /** Rute lama yang diganti rute baru pada tanggal yang sama — diarsipkan, tidak dihapus. */
  REPLACED: "replaced",
} as const;

export type RouteStatus = (typeof ROUTE_STATUSES)[keyof typeof ROUTE_STATUSES];

export const ALL_ROUTE_STATUSES: RouteStatus[] = [
  ROUTE_STATUSES.PLANNED,
  ROUTE_STATUSES.IN_PROGRESS,
  ROUTE_STATUSES.COMPLETED,
];

/** Semua status yang sah untuk filter API (termasuk arsip "replaced"). */
export const ALL_STORED_ROUTE_STATUSES: RouteStatus[] = [
  ...ALL_ROUTE_STATUSES,
  ROUTE_STATUSES.REPLACED,
];

export const ROUTE_STATUS_LABELS: Record<RouteStatus, string> = {
  planned: "Direncanakan",
  in_progress: "Sedang Berjalan",
  completed: "Selesai",
  replaced: "Diganti (arsip)",
};

export function isRouteStatus(value: string): value is RouteStatus {
  return (ALL_STORED_ROUTE_STATUSES as string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Titik awal (depot) optimasi rute — Denpasar Selatan, Bali
// ---------------------------------------------------------------------------
export const DEPOT = {
  name: "Depot Distribusi Unilever Denpasar Selatan",
  address: "Jl. Raya Sesetan No. 88, Sesetan, Denpasar Selatan, Bali 80223",
  latitude: -8.6985,
  longitude: 115.2135,
} as const;

// ---------------------------------------------------------------------------
// Parameter model AI (dipakai pada modul forecasting & routing)
// ---------------------------------------------------------------------------
export const FORECAST = {
  /** Model utama (PRD 6.1): Random Forest Regressor deret waktu. */
  MODEL_NAME: "Random Forest Regressor",
  /** Baseline pembanding: Linear Regression per toko-SKU. */
  BASELINE_NAME: "Linear Regression",
  /** Jumlah minggu histori minimum & maksimum yang dipakai (PRD: 8–12 minggu). */
  MIN_HISTORY_WEEKS: 4,
  MAX_HISTORY_WEEKS: 12,
  /** Jumlah lag mingguan yang menjadi fitur model (lag 1..3 minggu). */
  LAG_WEEKS: 3,
  /** Proporsi data uji (20% data uji / 80% data latih). */
  TEST_RATIO: 0.2,
  /** Hyperparameter Random Forest Regressor. */
  RF_TREES: 20,
  RF_MAX_DEPTH: 5,
  RF_MIN_SAMPLES_LEAF: 10,
  RF_FEATURE_SUBSET: 4,
  RF_SEED: 2026,
  /** Weighted Moving Average — dipakai untuk backtest MAE per baris (pembanding). */
  WMA_WINDOW: 8,
  WMA_WEIGHTS: [8, 7, 6, 5, 4, 3, 2, 1],
} as const;

/** Parameter optimasi rute berbobot urgensi (Weighted Nearest Neighbor). */
export const ROUTE_URGENCY = {
  /** Bobot urgensi (lambda): makin besar, makin mengutamakan toko Kritis. */
  WEIGHT: 1.5,
  /** Bobot skor per tingkat risiko produk untuk skor urgensi toko. */
  LEVEL_WEIGHT: { tinggi: 3, sedang: 2, rendah: 1 },
  /** Bonus urgensi untuk produk yang stoknya habis (0 unit). */
  OUT_OF_STOCK_BONUS: 2,
  /** Nilai ekuivalen km untuk toko dengan skor urgensi maksimum (sebelum × lambda). */
  URGENCY_KM_EQUIVALENT: 3,
} as const;

export const ROUTE_OPTIMIZATION = {
  /** Radius bumi rata-rata (km) untuk rumus Haversine. */
  EARTH_RADIUS_KM: 6371,
  /** Kecepatan rata-rata tempuh sales di perkotaan (km/jam) untuk estimasi waktu. */
  AVERAGE_SPEED_KMH: 20,
  /** Estimasi durasi kunjungan per toko (menit). */
  SERVICE_TIME_MINUTES: 15,
} as const;
