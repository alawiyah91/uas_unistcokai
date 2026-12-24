import { prisma } from "../prisma";
import { listVisitRoutes } from "../routing/service";
import type { VisitRouteItem } from "../routing/types";

/**
 * Data untuk halaman Riwayat & Aktivitas Admin (F-07) dan laporan:
 *  - activity_logs  : jejak audit semua pembaruan (append-only)
 *  - prediction_runs: riwayat sesi prediksi restock
 *  - visit_routes   : riwayat rute (termasuk rute arsip "replaced")
 *  - visit_stop_logs: riwayat pembaruan kunjungan sales
 * Semua data bersifat historis — tidak ada yang ditimpa/dihapus saat update.
 */

export type ActivityLogItem = {
  id: number;
  action: string;
  summary: string;
  actorName: string;
  actorRole: string | null;
  entityType: string | null;
  entityId: number | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

function parseJsonObject(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Riwayat aktivitas terbaru (terbaru lebih dulu). */
export async function getActivityHistory(limit = 100): Promise<ActivityLogItem[]> {
  const logs = await prisma.activityLog.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(limit, 1), 500),
  });

  return logs.map((log) => ({
    id: log.id,
    action: log.action,
    summary: log.summary,
    actorName: log.userName ?? "Sistem",
    actorRole: log.userRole,
    entityType: log.entityType,
    entityId: log.entityId,
    metadata: parseJsonObject(log.metadata),
    createdAt: log.createdAt.toISOString(),
  }));
}

export type VisitStopLogItem = {
  productId: number;
  skuCode: string;
  productName: string;
  actualStock: number;
  soldQuantity?: number;
  orderQuantity: number;
};

export type VisitHistoryEntry = {
  id: number;
  createdAt: string;
  userName: string | null;
  isVisited: boolean;
  notes: string | null;
  routeId: number;
  storeId: number;
  storeCode: string;
  storeName: string;
  visitOrder: number | null;
  items: VisitStopLogItem[];
  stockChanges: Array<{
    skuCode: string;
    productName: string;
    stockBefore: number | null;
    stockAfter: number;
    soldBefore?: number | null;
    soldAfter?: number | null;
  }>;
};

/** Riwayat pembaruan kunjungan sales (visit_stop_logs), terbaru lebih dulu. */
export async function getVisitStopHistory(limit = 50): Promise<VisitHistoryEntry[]> {
  const logs = await prisma.visitStopLog.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(limit, 1), 200),
    include: {
      stop: {
        select: {
          visitOrder: true,
          store: { select: { storeCode: true, name: true } },
        },
      },
    },
  });

  return logs.map((log) => {
    let items: VisitStopLogItem[] = [];
    try {
      const parsed: unknown = JSON.parse(log.itemsJson);
      if (Array.isArray(parsed)) items = parsed as VisitStopLogItem[];
    } catch {
      items = [];
    }

    let stockChanges: VisitHistoryEntry["stockChanges"] = [];
    if (log.stockChanges) {
      try {
        const parsed: unknown = JSON.parse(log.stockChanges);
        if (Array.isArray(parsed)) stockChanges = parsed as VisitHistoryEntry["stockChanges"];
      } catch {
        stockChanges = [];
      }
    }

    return {
      id: log.id,
      createdAt: log.createdAt.toISOString(),
      userName: log.userName,
      isVisited: log.isVisited,
      notes: log.notes,
      routeId: log.routeId,
      storeId: log.storeId,
      storeCode: log.stop.store.storeCode,
      storeName: log.stop.store.name,
      visitOrder: log.stop.visitOrder ?? null,
      items,
      stockChanges,
    };
  });
}

/** Semua rute (aktif + arsip "replaced"), terbaru lebih dulu — untuk riwayat rute. */
export async function getRouteHistory(): Promise<VisitRouteItem[]> {
  const [active, archived] = await Promise.all([
    listVisitRoutes(),
    listVisitRoutes({ status: "replaced" }),
  ]);

  return [...active, ...archived].sort(
    (a, b) => b.routeDate.localeCompare(a.routeDate) || b.id - a.id,
  );
}
