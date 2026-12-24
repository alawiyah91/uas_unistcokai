import { connection, type NextRequest } from "next/server";

import { API_ADMIN_ACTOR } from "@/lib/activity/logger";
import { readJsonObjectBody } from "@/lib/api/request";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import { getSessionUser } from "@/lib/auth/session";
import { parseDateOnly } from "@/lib/dates";
import {
  RouteGenerationError,
  generateVisitRoute,
} from "@/lib/routing/service";

/**
 * POST /api/routes/generate
 * Menghasilkan rute kunjungan optimal (Nearest Neighbor + Haversine) untuk
 * toko berprioritas tinggi/sedang, lalu menyimpannya ke visit_routes dan
 * visit_route_stops (khusus Admin).
 *
 * Body JSON opsional:
 *   {
 *     "salesId"?: number,          // default: satu-satunya akun sales
 *     "routeDate"?: "YYYY-MM-DD"   // default: hari ini (Asia/Makassar)
 *   }
 *
 * Respons 201:
 *   { data: VisitRouteItem, meta: { replacedRouteIds, candidateStoreCount } }
 */
export async function POST(request: NextRequest) {
  // Pastikan selalu dievaluasi saat request (tidak di-cache).
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const parsedBody = await readJsonObjectBody(request);
  if (!parsedBody.ok) {
    return apiError(
      "BAD_REQUEST",
      "Body permintaan harus berupa objek JSON yang valid.",
      400,
    );
  }
  const { body } = parsedBody;

  let salesId: number | undefined;
  if (body.salesId !== undefined && body.salesId !== null) {
    if (
      typeof body.salesId !== "number" ||
      !Number.isInteger(body.salesId) ||
      body.salesId <= 0
    ) {
      return apiError(
        "BAD_REQUEST",
        'Field "salesId" harus berupa bilangan bulat positif.',
        400,
      );
    }
    salesId = body.salesId;
  }

  let routeDate: Date | undefined;
  if (body.routeDate !== undefined && body.routeDate !== null) {
    if (typeof body.routeDate !== "string") {
      return apiError(
        "BAD_REQUEST",
        'Field "routeDate" harus berupa string tanggal dengan format "YYYY-MM-DD".',
        400,
      );
    }

    const parsedDate = parseDateOnly(body.routeDate);
    if (!parsedDate) {
      return apiError(
        "BAD_REQUEST",
        'Field "routeDate" tidak valid. Gunakan format "YYYY-MM-DD" dengan tanggal yang ada di kalender.',
        400,
      );
    }
    routeDate = parsedDate;
  }

  try {
    // Rute planned lama diarsipkan (bukan dihapus) — lihat riwayat di /admin/riwayat.
    const user = await getSessionUser();
    const actor = user
      ? { userId: user.id, userName: user.name, userRole: user.role }
      : API_ADMIN_ACTOR;

    const result = await generateVisitRoute({ salesId, routeDate, actor });

    return apiSuccess(
      result.route,
      {
        replacedRouteIds: result.replacedRouteIds,
        candidateStoreCount: result.candidateStoreCount,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof RouteGenerationError) {
      return apiError(error.code, error.message, error.status, error.details);
    }

    console.error("[UniStock AI] Gagal menghasilkan rute kunjungan:", error);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menghasilkan rute kunjungan.",
      500,
    );
  }
}
