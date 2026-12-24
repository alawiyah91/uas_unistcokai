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

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  tinggi: "Prioritas Tinggi",
  sedang: "Prioritas Sedang",
  rendah: "Prioritas Rendah",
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
 * Ambang rasio stok terhadap prediksi permintaan (sesuai PRD bagian 4.1):
 *   stok <= 20% prediksi           -> tinggi
 *   20% < stok <= 50% prediksi     -> sedang
 *   stok > 50% prediksi            -> rendah
 */
export const PRIORITY_THRESHOLDS = {
  HIGH_MAX_RATIO: 0.2,
  MEDIUM_MAX_RATIO: 0.5,
} as const;

/** Menentukan prioritas restock dari stok saat ini & prediksi permintaan. */
export function getPriorityLevel(
  currentStock: number,
  predictedDemand: number,
): PriorityLevel {
  const ratio =
    predictedDemand > 0 ? currentStock / predictedDemand : currentStock > 0 ? Infinity : 0;

  if (ratio <= PRIORITY_THRESHOLDS.HIGH_MAX_RATIO) return PRIORITY_LEVELS.HIGH;
  if (ratio <= PRIORITY_THRESHOLDS.MEDIUM_MAX_RATIO) return PRIORITY_LEVELS.MEDIUM;
  return PRIORITY_LEVELS.LOW;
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
  /** Jumlah minggu histori yang dipakai model Weighted Moving Average. */
  WMA_WINDOW: 8,
  /** Bobot WMA terbaru → terlama (jumlah = 8, ternormalisasi saat dihitung). */
  WMA_WEIGHTS: [8, 7, 6, 5, 4, 3, 2, 1],
  /** Minimal minggu histori agar prediksi dianggap valid. */
  MIN_HISTORY_WEEKS: 4,
} as const;

export const ROUTE_OPTIMIZATION = {
  /** Radius bumi rata-rata (km) untuk rumus Haversine. */
  EARTH_RADIUS_KM: 6371,
  /** Kecepatan rata-rata tempuh sales di perkotaan (km/jam) untuk estimasi waktu. */
  AVERAGE_SPEED_KMH: 20,
  /** Estimasi durasi kunjungan per toko (menit). */
  SERVICE_TIME_MINUTES: 15,
} as const;
