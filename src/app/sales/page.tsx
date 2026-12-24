import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Route as RouteIcon,
} from "lucide-react";

import {
  RouteWorkspace,
  type StopProductOption,
} from "@/components/sales/route-workspace";
import { getSessionUser } from "@/lib/auth/session";
import type { PriorityLevel, RouteStatus } from "@/lib/constants";
import {
  getTodayDateInTimeZone,
  parseDateOnly,
  toDateOnlyString,
} from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { listVisitRoutes } from "@/lib/routing/service";
import { cn, formatDateOnly } from "@/lib/utils";

// Halaman membaca sesi, searchParams, dan rute live per request; boleh blocking.
export const instant = false;

export const metadata: Metadata = { title: "Rute Kunjungan" };

type SalesPageProps = {
  searchParams: Promise<{ tanggal?: string | string[] }>;
};

const STATUS_WEIGHT: Record<RouteStatus, number> = {
  completed: 3,
  in_progress: 2,
  planned: 1,
  replaced: 0,
};

function addDays(dateOnly: string, delta: number): string {
  const date = parseDateOnly(dateOnly);
  if (!date) return dateOnly;
  date.setUTCDate(date.getUTCDate() + delta);
  return toDateOnlyString(date);
}

/** Halaman Peta Rute Sales + pencatatan kunjungan (F-05 & F-06). */
export default async function SalesPage({ searchParams }: SalesPageProps) {
  await connection();

  const user = await getSessionUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const rawTanggal = typeof params.tanggal === "string" ? params.tanggal.trim() : "";
  const parsedTanggal = rawTanggal ? parseDateOnly(rawTanggal) : null;

  const todayStr = toDateOnlyString(getTodayDateInTimeZone("Asia/Makassar"));
  const selectedDateStr = parsedTanggal ? toDateOnlyString(parsedTanggal) : todayStr;
  const prevDateStr = addDays(selectedDateStr, -1);
  const nextDateStr = addDays(selectedDateStr, 1);

  const latestRun = await prisma.predictionRun.findFirst({
    orderBy: { id: "desc" },
    select: { id: true },
  });

  const [allRoutes, products, predictions, histories] = await Promise.all([
    listVisitRoutes({ salesId: user.id }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { id: "asc" },
      select: { id: true, skuCode: true, name: true, category: true, unitPrice: true },
    }),
    // Hanya prediksi dari RUN TERBARU (bukan seluruh riwayat run).
    prisma.restockPrediction.findMany({
      where: latestRun ? { runId: latestRun.id } : { runId: null },
      select: {
        storeId: true,
        productId: true,
        priorityLevel: true,
        predictedDemand: true,
        recommendedRestock: true,
      },
    }),
    // Stok aktual = current_stock dari catatan sales_history terbaru tiap toko-produk.
    prisma.salesHistory.findMany({
      select: { storeId: true, productId: true, currentStock: true },
      orderBy: [{ storeId: "asc" }, { productId: "asc" }, { recordedAt: "asc" }],
    }),
  ]);

  const predictionByKey = new Map(
    predictions.map((prediction) => [
      `${prediction.storeId}:${prediction.productId}`,
      prediction,
    ]),
  );
  const latestStockByKey = new Map<string, number>();
  for (const history of histories) {
    latestStockByKey.set(`${history.storeId}:${history.productId}`, history.currentStock);
  }

  // Untuk tanggal yang sama, utamakan rute yang paling jauh progresnya.
  const route =
    allRoutes
      .filter((item) => item.routeDate === selectedDateStr)
      .sort(
        (a, b) => STATUS_WEIGHT[b.status] - STATUS_WEIGHT[a.status] || b.id - a.id,
      )[0] ?? null;

  const stopProducts: Record<number, StopProductOption[]> = {};
  if (route) {
    for (const stop of route.stops) {
      stopProducts[stop.storeId] = products.map((product) => {
        const prediction = predictionByKey.get(`${stop.storeId}:${product.id}`);
        const priority = (prediction?.priorityLevel ?? null) as PriorityLevel | null;
        const recommended = prediction?.recommendedRestock ?? null;
        const defaultOrder =
          priority && priority !== "rendah" && recommended !== null
            ? Math.ceil(recommended)
            : 0;

        return {
          productId: product.id,
          skuCode: product.skuCode,
          productName: product.name,
          category: product.category,
          unitPrice: product.unitPrice,
          currentStock:
            latestStockByKey.get(`${stop.storeId}:${product.id}`) ?? 0,
          predictedDemand: prediction?.predictedDemand ?? null,
          recommendedRestock: recommended,
          priorityLevel: priority,
          defaultOrder,
        };
      });
    }
  }

  const otherRoutes = allRoutes
    .filter((item) => item.routeDate !== selectedDateStr)
    .slice(0, 6);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 2xl:max-w-[88rem]">
      <header className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.18em] text-brand-600 uppercase">
            Rute Kunjungan
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Peta Rute &amp; Pencatatan Kunjungan
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Ikuti urutan kunjungan optimal (Weighted Nearest Neighbor) dari depot,
            perbarui sisa stok fisik dan jumlah terjual di warung, catat order
            restock sesuai rekomendasi AI, lalu perbarui status kunjungan
            (Belum Dikunjungi / Selesai / Tertunda).
          </p>
        </div>

        {/* Navigasi tanggal rute */}
        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/sales?tanggal=${prevDateStr}`}
              aria-label="Hari sebelumnya"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <ChevronLeft className="size-4.5" aria-hidden="true" />
            </Link>
            <form method="get" className="flex min-w-0 flex-wrap items-center gap-2">
              <label htmlFor="tanggal" className="sr-only">
                Pilih tanggal rute
              </label>
              <input
                id="tanggal"
                type="date"
                name="tanggal"
                defaultValue={selectedDateStr}
                className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                Buka
              </button>
            </form>
            <Link
              href={`/sales?tanggal=${nextDateStr}`}
              aria-label="Hari berikutnya"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <ChevronRight className="size-4.5" aria-hidden="true" />
            </Link>
          </div>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {selectedDateStr === todayStr ? "Hari ini · " : ""}
              {formatDateOnly(selectedDateStr)}
            </span>
            {selectedDateStr !== todayStr ? (
              <Link
                href="/sales"
                className="font-semibold text-brand-700 hover:underline"
              >
                Kembali ke hari ini
              </Link>
            ) : null}
          </p>
        </div>
      </header>

      {allRoutes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
            Rute Anda:
          </span>
          {allRoutes.slice(0, 6).map((item) => (
            <Link
              key={item.id}
              href={`/sales?tanggal=${item.routeDate}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 transition",
                item.routeDate === selectedDateStr
                  ? "bg-brand-600 text-white ring-brand-600"
                  : "bg-white text-slate-600 ring-slate-200 hover:text-brand-700 hover:ring-brand-200",
              )}
            >
              {formatDateOnly(item.routeDate, { day: "numeric", month: "short" })} ·{" "}
              {item.completedStops}/{item.totalStops} stop
            </Link>
          ))}
        </div>
      ) : null}

      {route ? (
        <RouteWorkspace key={route.id} route={route} stopProducts={stopProducts} />
      ) : (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-600/10">
            <RouteIcon className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Belum ada rute untuk {formatDateOnly(selectedDateStr)}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
            Rute kunjungan dibuat oleh Admin / Supervisor Distribusi dari
            dashboard. Pilih tanggal lain di atas, atau hubungi Admin untuk
            membuat rute pada tanggal ini.
          </p>

          {otherRoutes.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Tanggal lain yang tersedia:
              </span>
              {otherRoutes.map((item) => (
                <Link
                  key={item.id}
                  href={`/sales?tanggal=${item.routeDate}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
                >
                  {formatDateOnly(item.routeDate, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-xs text-slate-400">
              Belum ada rute yang ditugaskan untuk akun Anda.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
