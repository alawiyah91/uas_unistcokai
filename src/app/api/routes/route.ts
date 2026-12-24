import { connection, type NextRequest } from "next/server";

import { parsePositiveIntParam } from "@/lib/api/request";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import {
  ALL_STORED_ROUTE_STATUSES,
  isRouteStatus,
  type RouteStatus,
} from "@/lib/constants";
import { parseDateOnly, toDateOnlyString } from "@/lib/dates";
import { listVisitRoutes } from "@/lib/routing/service";

/**
 * GET /api/routes
 * Daftar rute kunjungan yang tersimpan (khusus Admin), terbaru lebih dulu.
 *
 * Query parameter opsional:
 *   - salesId   : bilangan bulat positif
 *   - status    : planned | in_progress | completed
 *   - routeDate : YYYY-MM-DD
 */
export async function GET(request: NextRequest) {
  // Pastikan selalu dievaluasi saat request (tidak di-cache).
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = request.nextUrl;

  let status: RouteStatus | undefined;
  const statusParam = searchParams.get("status")?.trim() ?? "";
  if (statusParam !== "") {
    if (!isRouteStatus(statusParam)) {
      return apiError(
        "BAD_REQUEST",
        `Parameter "status" harus salah satu dari: ${ALL_STORED_ROUTE_STATUSES.join(", ")}.`,
        400,
      );
    }
    status = statusParam;
  }

  const salesId = parsePositiveIntParam(searchParams.get("salesId"));
  if (salesId === null) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "salesId" harus berupa bilangan bulat positif.',
      400,
    );
  }

  let routeDate: Date | undefined;
  const routeDateParam = searchParams.get("routeDate")?.trim() ?? "";
  if (routeDateParam !== "") {
    const parsedDate = parseDateOnly(routeDateParam);
    if (!parsedDate) {
      return apiError(
        "BAD_REQUEST",
        'Parameter "routeDate" tidak valid. Gunakan format "YYYY-MM-DD".',
        400,
      );
    }
    routeDate = parsedDate;
  }

  try {
    const routes = await listVisitRoutes({ salesId, status, routeDate });

    return apiSuccess(
      { routes },
      {
        total: routes.length,
        filters: {
          salesId: salesId ?? null,
          status: status ?? null,
          routeDate: routeDate ? toDateOnlyString(routeDate) : null,
        },
      },
    );
  } catch (error) {
    console.error("[UniStock AI] Gagal memuat daftar rute kunjungan:", error);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal memuat daftar rute kunjungan.",
      500,
    );
  }
}
