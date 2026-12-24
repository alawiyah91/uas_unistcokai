import { connection, NextResponse, type NextRequest } from "next/server";

import { parsePositiveIntParam } from "@/lib/api/request";
import { apiError } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import {
  ALL_STORED_ROUTE_STATUSES,
  isRouteStatus,
  type RouteStatus,
} from "@/lib/constants";
import { getTodayDateInTimeZone, parseDateOnly, toDateOnlyString } from "@/lib/dates";
import { getLatestPredictionSnapshot } from "@/lib/forecasting/service";
import {
  buildActivityCsv,
  buildEvaluationCsv,
  buildPredictionCsv,
  buildRouteCsv,
} from "@/lib/reporting/csv";
import { getActivityHistory } from "@/lib/reporting/history";
import { getReportData } from "@/lib/reporting/service";

const DATASETS = ["prediksi", "rute", "aktivitas", "evaluasi"] as const;

function csvResponse(csv: string, filename: string): NextResponse {
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * GET /api/reports/export?dataset=prediksi|rute|aktivitas|evaluasi  (FR-06, khusus Admin)
 *
 * - dataset=prediksi  : CSV prediksi restock terbaru; tambahkan `runId` untuk
 *                       mengunduh hasil sesi prediksi lama dari riwayat.
 * - dataset=rute      : CSV rute kunjungan + pencatatan kunjungan (satu baris
 *                       per perhentian). Filter: routeDate, status, salesId.
 * - dataset=aktivitas : CSV jejak audit activity_logs (semua pembaruan data).
 * - dataset=evaluasi  : CSV sampel data uji 20% (prediksi Random Forest vs aktual,
 *                       MAE/RMSE/MAPE) untuk laporan evaluasi model AI.
 */
export async function GET(request: NextRequest) {
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = request.nextUrl;
  const dataset = searchParams.get("dataset")?.trim().toLowerCase() ?? "";

  if (!(DATASETS as readonly string[]).includes(dataset)) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "dataset" wajib diisi dengan "prediksi", "rute", "aktivitas", atau "evaluasi".',
      400,
    );
  }

  const today = toDateOnlyString(getTodayDateInTimeZone("Asia/Makassar"));

  try {
    if (dataset === "prediksi") {
      const runId = parsePositiveIntParam(searchParams.get("runId"));
      if (runId === null) {
        return apiError(
          "BAD_REQUEST",
          'Parameter "runId" harus berupa bilangan bulat positif.',
          400,
        );
      }

      const snapshot = await getLatestPredictionSnapshot(
        runId !== undefined ? { runId } : {},
      );
      if (snapshot.generatedAt === null) {
        return apiError(
          "NOT_FOUND",
          runId !== undefined
            ? `Run prediksi dengan id ${runId} tidak ditemukan.`
            : "Belum ada hasil prediksi restock.",
          404,
        );
      }

      return csvResponse(
        buildPredictionCsv(snapshot),
        `unistock-prediksi-${runId !== undefined ? `run${runId}-` : ""}${today}.csv`,
      );
    }

    if (dataset === "aktivitas") {
      const logs = await getActivityHistory(500);
      return csvResponse(buildActivityCsv(logs), `unistock-aktivitas-${today}.csv`);
    }

    if (dataset === "evaluasi") {
      const snapshot = await getLatestPredictionSnapshot();
      if (snapshot.generatedAt === null || snapshot.evalSamples.length === 0) {
        return apiError(
          "NOT_FOUND",
          "Belum ada sampel evaluasi model. Jalankan prediksi restock terlebih dahulu.",
          404,
        );
      }
      return csvResponse(
        buildEvaluationCsv(snapshot),
        `unistock-evaluasi-model-${today}.csv`,
      );
    }

    // dataset === "rute"
    let routeDate: Date | undefined;
    let status: RouteStatus | undefined;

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

    const report = await getReportData({ routeDate, status, salesId });

    return csvResponse(
      buildRouteCsv(report.routes),
      `unistock-rute-${routeDate ? toDateOnlyString(routeDate) : today}.csv`,
    );
  } catch (error) {
    console.error("[UniStock AI] Gagal membuat ekspor CSV:", error);
    return apiError("INTERNAL_ERROR", "Gagal membuat file CSV.", 500);
  }
}
