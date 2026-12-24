import {
  ROLES,
  ROUTE_STATUSES,
  type RouteStatus,
} from "../constants";
import { getLatestPredictionSnapshot } from "../forecasting/service";
import type {
  PredictionSnapshot,
  RestockPredictionItem,
} from "../forecasting/types";
import { roundTo } from "../math";
import { prisma } from "../prisma";
import { listVisitRoutes } from "../routing/service";
import type { VisitRouteItem } from "../routing/types";

/**
 * Layanan data untuk dashboard Admin (F-02) dan laporan (F-07).
 * Semua angka dihitung dari database (snapshot restock_predictions, routes).
 */

/** Data satu batang grafik perbandingan stok vs permintaan. */
export type DemandChartDatum = {
  key: string;
  /** Label pendek untuk sumbu grafik, mis. "Lifebuoy 85g" atau "STR-001". */
  label: string;
  /** Nama lengkap untuk tooltip. */
  fullName: string;
  currentStock: number;
  predictedDemand: number;
  recommendedRestock: number;
};

export type DemandChartData = {
  byProduct: DemandChartDatum[];
  byStore: DemandChartDatum[];
};

export type RouteSummary = {
  total: number;
  planned: number;
  inProgress: number;
  completed: number;
  totalInitialKm: number;
  totalOptimizedKm: number;
  totalStops: number;
  completedStops: number;
  totalOrderUnits: number;
};

/** Data tren penjualan mingguan per kategori produk (FR-06). */
export type CategorySalesTrend = {
  /** Label minggu (mis. "12 Okt"), terurut lama → baru. */
  weeks: string[];
  categories: string[];
  /** Setiap baris: { week: label, [kategori]: unit terjual }. */
  rows: Array<Record<string, string | number>>;
  /** Total unit terjual per kategori selama periode histori. */
  totals: Array<{ category: string; units: number }>;
};

export type DashboardData = {
  storeCount: number;
  productCount: number;
  salesUserCount: number;
  adminCount: number;
  snapshot: PredictionSnapshot;
  hasPredictions: boolean;
  chart: DemandChartData;
  /** Tren penjualan mingguan per kategori dari sales_history. */
  categoryTrend: CategorySalesTrend;
  /** Kombinasi toko-produk dengan stok saat ini habis (0 unit). */
  outOfStockItems: RestockPredictionItem[];
  /** Produk prioritas tinggi/sedang untuk tabel aksi cepat (maks. 8). */
  topActions: RestockPredictionItem[];
  /** Estimasi nilai restock = total rekomendasi x harga satuan (Rupiah). */
  estimatedRestockValue: number;
  routes: VisitRouteItem[];
  routeSummary: RouteSummary;
};

export type ReportFilters = {
  routeDate?: Date;
  status?: RouteStatus;
  salesId?: number;
};

export type ReportData = {
  snapshot: PredictionSnapshot;
  routes: VisitRouteItem[];
  estimatedRestockValue: number;
  generatedAt: Date;
};

/** Label pendek produk: kata pertama + ukuran (kata terakhir). */
export function shortProductName(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length <= 2) return name.trim();
  return `${words[0]} ${words[words.length - 1]}`;
}

/** Estimasi nilai uang dari total rekomendasi restock (Rupiah). */
export function calculateEstimatedRestockValue(
  items: readonly RestockPredictionItem[],
): number {
  return roundTo(
    items.reduce(
      (total, item) => total + item.recommendedRestock * item.unitPrice,
      0,
    ),
    0,
  );
}

function buildChartData(
  items: readonly RestockPredictionItem[],
): DemandChartData {
  const productMap = new Map<number, DemandChartDatum>();
  const storeMap = new Map<number, DemandChartDatum>();

  for (const item of items) {
    let product = productMap.get(item.productId);
    if (!product) {
      product = {
        key: String(item.productId),
        label: shortProductName(item.productName),
        fullName: item.productName,
        currentStock: 0,
        predictedDemand: 0,
        recommendedRestock: 0,
      };
      productMap.set(item.productId, product);
    }
    product.currentStock += item.currentStock;
    product.predictedDemand += item.predictedDemand;
    product.recommendedRestock += item.recommendedRestock;

    let store = storeMap.get(item.storeId);
    if (!store) {
      store = {
        key: String(item.storeId),
        // Sumbu grafik memakai nomor toko (001..010); nama lengkap untuk tooltip.
        label: item.storeCode.replace(/^STR-/, ""),
        fullName: `${item.storeCode} · ${item.storeName}`,
        currentStock: 0,
        predictedDemand: 0,
        recommendedRestock: 0,
      };
      storeMap.set(item.storeId, store);
    }
    store.currentStock += item.currentStock;
    store.predictedDemand += item.predictedDemand;
    store.recommendedRestock += item.recommendedRestock;
  }

  const finalize = (list: DemandChartDatum[]) =>
    list.map((datum) => ({
      ...datum,
      currentStock: roundTo(datum.currentStock, 2),
      predictedDemand: roundTo(datum.predictedDemand, 2),
      recommendedRestock: roundTo(datum.recommendedRestock, 2),
    }));

  return {
    byProduct: finalize(
      [...productMap.values()].sort((a, b) => Number(a.key) - Number(b.key)),
    ),
    byStore: finalize(
      [...storeMap.values()].sort((a, b) => a.label.localeCompare(b.label)),
    ),
  };
}

export function summarizeRoutes(routes: readonly VisitRouteItem[]): RouteSummary {
  const summary: RouteSummary = {
    total: routes.length,
    planned: 0,
    inProgress: 0,
    completed: 0,
    totalInitialKm: 0,
    totalOptimizedKm: 0,
    totalStops: 0,
    completedStops: 0,
    totalOrderUnits: 0,
  };

  for (const route of routes) {
    if (route.status === ROUTE_STATUSES.PLANNED) summary.planned += 1;
    else if (route.status === ROUTE_STATUSES.IN_PROGRESS) summary.inProgress += 1;
    else if (route.status === ROUTE_STATUSES.COMPLETED) summary.completed += 1;

    summary.totalInitialKm += route.initialDistanceKm;
    summary.totalOptimizedKm += route.optimizedDistanceKm;
    summary.totalStops += route.totalStops;
    summary.completedStops += route.completedStops;
    summary.totalOrderUnits += route.stops.reduce(
      (total, stop) =>
        total + stop.items.reduce((sum, item) => sum + item.orderQuantity, 0),
      0,
    );
  }

  summary.totalInitialKm = roundTo(summary.totalInitialKm, 2);
  summary.totalOptimizedKm = roundTo(summary.totalOptimizedKm, 2);

  return summary;
}

const WEEK_LABEL_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/** Agregasi qty_sold per minggu × kategori produk dari histori penjualan. */
export async function getCategorySalesTrend(): Promise<CategorySalesTrend> {
  const history = await prisma.salesHistory.findMany({
    select: {
      recordedAt: true,
      unitsSold: true,
      product: { select: { category: true } },
    },
    orderBy: { recordedAt: "asc" },
  });

  const weekKeys = new Map<number, string>();
  const categorySet = new Set<string>();
  const cells = new Map<string, number>();
  const totalsByCategory = new Map<string, number>();

  for (const row of history) {
    const category = row.product.category;
    const weekKey = row.recordedAt.toISOString().slice(0, 10);
    if (!weekKeys.has(row.recordedAt.getTime())) {
      weekKeys.set(row.recordedAt.getTime(), row.recordedAt.toISOString());
    }
    categorySet.add(category);

    const cellKey = `${weekKey}|${category}`;
    cells.set(cellKey, (cells.get(cellKey) ?? 0) + row.unitsSold);
    totalsByCategory.set(category, (totalsByCategory.get(category) ?? 0) + row.unitsSold);
  }

  const sortedWeekIsos = [...weekKeys.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, iso]) => iso);
  const categories = [...categorySet].sort((a, b) => a.localeCompare(b));
  const weeks = sortedWeekIsos.map((iso) =>
    WEEK_LABEL_FORMAT.format(new Date(iso)),
  );

  const rows: Array<Record<string, string | number>> = sortedWeekIsos.map((iso) => {
    const weekKey = iso.slice(0, 10);
    const row: Record<string, string | number> = {
      week: WEEK_LABEL_FORMAT.format(new Date(iso)),
    };
    for (const category of categories) {
      row[category] = cells.get(`${weekKey}|${category}`) ?? 0;
    }
    return row;
  });

  const totals = categories
    .map((category) => ({
      category,
      units: totalsByCategory.get(category) ?? 0,
    }))
    .sort((a, b) => b.units - a.units);

  return { weeks, categories, rows, totals };
}

/** Data lengkap dashboard analitik Admin. */
export async function getDashboardData(): Promise<DashboardData> {
  const [
    storeCount,
    productCount,
    salesUserCount,
    adminCount,
    snapshot,
    routes,
    categoryTrend,
  ] = await Promise.all([
    prisma.store.count({ where: { isActive: true } }),
    prisma.product.count({ where: { isActive: true } }),
    prisma.user.count({ where: { role: ROLES.SALES, isActive: true } }),
    prisma.user.count({ where: { role: ROLES.ADMIN, isActive: true } }),
    getLatestPredictionSnapshot(),
    listVisitRoutes(),
    getCategorySalesTrend(),
  ]);

  const items = snapshot.predictions;
  const hasPredictions = snapshot.generatedAt !== null && items.length > 0;

  const outOfStockItems = items
    .filter((item) => item.currentStock <= 0)
    .sort((a, b) => b.recommendedRestock - a.recommendedRestock);

  const topActions = items
    .filter(
      (item) => item.priorityLevel === "tinggi" || item.priorityLevel === "sedang",
    )
    .slice(0, 8);

  return {
    storeCount,
    productCount,
    salesUserCount,
    adminCount,
    snapshot,
    hasPredictions,
    chart: buildChartData(items),
    categoryTrend,
    outOfStockItems,
    topActions,
    estimatedRestockValue: calculateEstimatedRestockValue(items),
    routes,
    routeSummary: summarizeRoutes(routes),
  };
}

/** Data laporan (dipakai halaman laporan Admin & ekspor CSV). */
export async function getReportData(
  filters: ReportFilters = {},
): Promise<ReportData> {
  const [snapshot, routes] = await Promise.all([
    getLatestPredictionSnapshot(),
    listVisitRoutes({
      routeDate: filters.routeDate,
      status: filters.status,
      salesId: filters.salesId,
    }),
  ]);

  return {
    snapshot,
    routes,
    estimatedRestockValue: calculateEstimatedRestockValue(snapshot.predictions),
    generatedAt: new Date(),
  };
}
