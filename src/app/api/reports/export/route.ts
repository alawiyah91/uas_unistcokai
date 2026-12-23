import { connection, NextResponse, type NextRequest } from "next/server";

import { parsePositiveIntParam } from "@/lib/api/request";
import { apiError } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import {
  ALL_ROUTE_STATUSES,
  isRouteStatus,
  type RouteStatus,
} from "@/lib/constants";
import { getTodayDateInTimeZone, parseDateOnly, toDateOnlyString } from "@/lib/dates";
import { buildPredictionCsv, buildRouteCsv } from "@/lib/reporting/csv";
import { getReportData } from "@/lib/reporting/service";

/**
 * GET /api/reports/export?dataset=prediksi|rute  (F-07, khusus Admin)
 *
 * - dataset=prediksi : CSV seluruh baris prediksi restock terbaru.
 * - dataset=rute     : CSV rute kunjungan + hasil pencatatan kunjungan
 *                      (satu baris per perhentian). Filter opsional:
 *                      routeDate (YYYY-MM-DD), status, salesId.
 *
 * Respons: file CSV (UTF-8 dengan BOM) sebagai attachment.
 */
export async function GET(request: NextRequest) {
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = request.nextUrl;
  const dataset = searchParams.get("dataset")?.trim().toLowerCase() ?? "";

  if (dataset !== "prediksi" && dataset !== "rute") {
    return apiError(
      "BAD_REQUEST",
      'Parameter "dataset" wajib diisi dengan "prediksi" atau "rute".',
      400,
    );
  }

  let routeDate: Date | undefined;
  let status: RouteStatus | undefined;
  let salesId: number | undefined;

  if (dataset === "rute") {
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

    const statusParam = searchParams.get("status")?.trim() ?? "";
    if (statusParam !== "") {
      if (!isRouteStatus(statusParam)) {
        return apiError(
          "BAD_REQUEST",
          `Parameter "status" harus salah satu dari: ${ALL_ROUTE_STATUSES.join(", ")}.`,
          400,
        );
      }
      status = statusParam;
    }

    const parsedSalesId = parsePositiveIntParam(searchParams.get("salesId"));
    if (parsedSalesId === null) {
      return apiError(
        "BAD_REQUEST",
        'Parameter "salesId" harus berupa bilangan bulat positif.',
        400,
      );
    }
    salesId = parsedSalesId;
  }

  try {
    const report = await getReportData({ routeDate, status, salesId });
    const today = toDateOnlyString(getTodayDateInTimeZone("Asia/Makassar"));

    let csv: string;
    let filename: string;

    if (dataset === "prediksi") {
      csv = buildPredictionCsv(report.snapshot);
      filename = `unistock-prediksi-${today}.csv`;
    } else {
      csv = buildRouteCsv(report.routes);
      filename = `unistock-rute-${routeDate ? toDateOnlyString(routeDate) : today}.csv`;
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[UniStock AI] Gagal membuat ekspor CSV:", error);
    return apiError("INTERNAL_ERROR", "Gagal membuat file CSV.", 500);
  }
}
