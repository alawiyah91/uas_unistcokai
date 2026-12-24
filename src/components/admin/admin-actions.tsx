"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  RefreshCw,
  Route,
} from "lucide-react";

import type { RouteStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";

type ActionState = "idle" | "predictions" | "route";

type AdminActionsProps = {
  hasPredictions: boolean;
  /** Status rute sales untuk tanggal hari ini (null bila belum ada). */
  routeTodayStatus: RouteStatus | null;
};

/**
 * Tombol aksi cepat Admin: menjalankan ulang prediksi restock (F-04) dan
 * membentuk rute kunjungan hari ini (F-05) lewat API dengan sesi login.
 * Didesain untuk ditempatkan di atas banner biru dashboard.
 */
export function AdminActions({
  hasPredictions,
  routeTodayStatus,
}: AdminActionsProps) {
  const router = useRouter();
  const [working, setWorking] = useState<ActionState>("idle");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const routeLocked =
    routeTodayStatus === "in_progress" || routeTodayStatus === "completed";

  async function run(action: Exclude<ActionState, "idle">) {
    setWorking(action);
    setFeedback(null);

    try {
      const endpoint =
        action === "predictions"
          ? "/api/predictions/generate"
          : "/api/routes/generate";
      const response = await fetch(endpoint, { method: "POST" });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload?.error?.message ?? "Permintaan gagal diproses.",
        });
        return;
      }

      if (action === "predictions") {
        const summary = payload?.data?.summary;
        const counts = summary?.priorityCounts;
        setFeedback({
          type: "success",
          text: `Prediksi diperbarui: ${summary?.totalPredictions ?? 0} kombinasi toko × produk (${counts?.tinggi ?? 0} tinggi, ${counts?.sedang ?? 0} sedang, ${counts?.rendah ?? 0} rendah).`,
        });
      } else {
        const route = payload?.data;
        setFeedback({
          type: "success",
          text: `Rute ${route?.routeDate ?? "hari ini"} siap: ${route?.totalStops ?? 0} stop · ${route?.optimizedDistanceKm ?? 0} km (hemat ${route?.savingsPercent ?? 0}% dari ${route?.initialDistanceKm ?? 0} km).`,
        });
      }

      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Tidak dapat terhubung ke server. Coba lagi.",
      });
    } finally {
      setWorking("idle");
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2.5 sm:items-end">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-end">
        <button
          type="button"
          onClick={() => run("predictions")}
          disabled={working !== "idle"}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold whitespace-nowrap text-white shadow-sm backdrop-blur transition hover:border-white/40 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {working === "predictions" ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          {working === "predictions"
            ? "Menghitung..."
            : hasPredictions
              ? "Perbarui Prediksi"
              : "Jalankan Prediksi"}
        </button>

        <button
          type="button"
          onClick={() => run("route")}
          disabled={working !== "idle" || !hasPredictions || routeLocked}
          title={
            !hasPredictions
              ? "Jalankan prediksi restock terlebih dahulu"
              : routeLocked
                ? "Rute hari ini sudah berjalan atau selesai"
                : undefined
          }
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold whitespace-nowrap text-brand-700 shadow-lg shadow-brand-950/20 transition hover:-translate-y-0.5 hover:bg-brand-50 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
        >
          {working === "route" ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Route className="size-4" aria-hidden="true" />
          )}
          {working === "route"
            ? "Mengoptimalkan..."
            : routeLocked
              ? "Rute Hari Ini Terkunci"
              : routeTodayStatus === "planned"
                ? "Perbarui Rute Hari Ini"
                : "Buat Rute Hari Ini"}
        </button>
      </div>

      {routeLocked && !feedback ? (
        <p className="text-[11px] text-brand-50/80 sm:text-right">
          Rute hari ini sudah {routeTodayStatus === "completed" ? "selesai" : "berjalan"}{" "}
          sehingga tidak dapat dibuat ulang.
        </p>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={cn(
            "flex max-w-md items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium shadow-sm ring-1 backdrop-blur",
            feedback.type === "success"
              ? "bg-emerald-400/15 text-emerald-50 ring-emerald-300/30"
              : "bg-rose-500/20 text-rose-50 ring-rose-300/30",
          )}
        >
          {feedback.type === "success" ? (
            <CircleCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </p>
      ) : null}
    </div>
  );
}
