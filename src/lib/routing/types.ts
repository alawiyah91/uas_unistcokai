import type { PriorityLevel, RouteStatus } from "../constants";

/** Informasi titik awal (depot) rute. */
export type RouteDepot = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

/** Sebaran prioritas produk sebuah toko pada snapshot prediksi restock saat ini. */
export type StorePriorityCounts = Record<PriorityLevel, number>;

/** Hasil pencatatan kunjungan (F-06) untuk satu produk di sebuah perhentian. */
export type VisitStopItemRecord = {
  id: number;
  productId: number;
  skuCode: string;
  productName: string;
  category: string;
  /** Sisa stok aktual hasil stock opname di warung (unit). */
  actualStock: number;
  /** Jumlah barang yang dipesan untuk restock (unit). */
  orderQuantity: number;
  recordedAt: string;
};

/** Ringkasan satu pembaruan kunjungan pada perhentian (dari visit_stop_logs). */
export type VisitStopLogSummary = {
  id: number;
  createdAt: string;
  userName: string | null;
  isVisited: boolean;
  notes: string | null;
};

/** Satu perhentian (toko) dalam rute kunjungan. */
export type VisitRouteStopItem = {
  id: number;
  /** Urutan kunjungan mulai dari 1 (toko pertama setelah depot). */
  visitOrder: number;
  storeId: number;
  storeCode: string;
  storeName: string;
  address: string;
  latitude: number;
  longitude: number;
  /** Jarak dari titik sebelumnya (depot untuk urutan 1), km. */
  distanceFromPrevKm: number;
  isVisited: boolean;
  notes: string | null;
  /** Prioritas toko = prioritas tertinggi dari produknya pada snapshot prediksi (null bila tidak ada prediksi). */
  storePriority: PriorityLevel | null;
  priorityCounts: StorePriorityCounts;
  /** Hasil pencatatan stok aktual & order restock oleh sales (kosong bila belum dikunjungi). */
  items: VisitStopItemRecord[];
  /** Riwayat pembaruan kunjungan terbaru (maks. 5) — riwayat lengkap ada di visit_stop_logs. */
  logs: VisitStopLogSummary[];
};

/** Rute kunjungan lengkap: depot -> stops (visitOrder 1..n) -> depot. */
export type VisitRouteItem = {
  id: number;
  salesId: number;
  salesName: string;
  salesEmail: string;
  /** Tanggal rute, format YYYY-MM-DD. */
  routeDate: string;
  status: RouteStatus;
  /** Jarak rute awal (urutan default toko berdasarkan kode toko), km. */
  initialDistanceKm: number;
  /** Jarak rute optimal hasil Nearest Neighbor Heuristic, km. */
  optimizedDistanceKm: number;
  savingsKm: number;
  savingsPercent: number;
  /** Jarak leg terakhir: toko terakhir -> depot, km. */
  returnToDepotKm: number;
  /** Estimasi durasi kunjungan: waktu tempuh + waktu layanan per toko (menit). */
  estimatedDurationMinutes: number;
  totalStops: number;
  completedStops: number;
  depot: RouteDepot;
  stops: VisitRouteStopItem[];
};

export type RouteFilters = {
  salesId?: number;
  status?: RouteStatus;
  routeDate?: Date;
};

export type GenerateRouteInput = {
  /** Default: satu-satunya akun sales; wajib bila akun sales lebih dari satu. */
  salesId?: number;
  /** Default: tanggal hari ini di zona Asia/Makassar (WITA). */
  routeDate?: Date;
  /** Waktu acuan untuk tanggal default (memudahkan pengujian). */
  now?: Date;
  /** Pelaku (user sesi / API Admin) untuk jejak audit. */
  actor?: { userId?: number | null; userName?: string | null; userRole?: string | null };
};

export type GeneratedRouteResult = {
  route: VisitRouteItem;
  /**
   * Id rute `planned` lama pada sales & tanggal yang sama yang diganti.
   * Rute lama TIDAK dihapus — statusnya diarsipkan menjadi "replaced".
   */
  replacedRouteIds: number[];
  /** Jumlah toko prioritas tinggi/sedang yang menjadi kandidat perhentian. */
  candidateStoreCount: number;
};
