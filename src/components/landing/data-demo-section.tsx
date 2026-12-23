import { Suspense } from "react";
import { connection } from "next/server";
import {
  CalendarRange,
  ChartColumn,
  Database,
  Package,
  Store,
  TrendingUp,
  Users,
} from "lucide-react";

import { SectionHeading } from "@/components/ui/section-heading";
import { ROLES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { formatDate, formatNumber } from "@/lib/utils";

type DatabaseSummary = {
  storeCount: number;
  productCount: number;
  salesHistoryCount: number;
  totalUnitsSold: number;
  periodStart: Date | null;
  periodEnd: Date | null;
  adminCount: number;
  salesUserCount: number;
};

/**
 * Membaca ringkasan data langsung dari SQLite (request-time, bukan di-cache).
 * Mengembalikan null bila database belum dimigrasi/di-seed atau gagal diakses.
 */
async function getDatabaseSummary(): Promise<DatabaseSummary | null> {
  await connection();

  try {
    const [
      storeCount,
      productCount,
      salesHistoryCount,
      adminCount,
      salesUserCount,
      salesAggregate,
    ] = await Promise.all([
      prisma.store.count(),
      prisma.product.count(),
      prisma.salesHistory.count(),
      prisma.user.count({ where: { role: ROLES.ADMIN } }),
      prisma.user.count({ where: { role: ROLES.SALES } }),
      prisma.salesHistory.aggregate({
        _sum: { unitsSold: true },
        _min: { recordedAt: true },
        _max: { recordedAt: true },
      }),
    ]);

    if (storeCount === 0) return null;

    return {
      storeCount,
      productCount,
      salesHistoryCount,
      totalUnitsSold: salesAggregate._sum.unitsSold ?? 0,
      periodStart: salesAggregate._min.recordedAt,
      periodEnd: salesAggregate._max.recordedAt,
      adminCount,
      salesUserCount,
    };
  } catch (error) {
    console.error("[UniStock AI] Gagal membaca ringkasan database:", error);
    return null;
  }
}

function DatabaseUnavailable() {
  return (
    <div className="rounded-2xl border border-amber-300/70 bg-amber-50 p-6 text-center">
      <p className="text-sm font-semibold text-amber-900">
        Database belum siap atau belum di-seed.
      </p>
      <p className="mt-2 text-sm text-amber-800">
        Jalankan perintah berikut dari folder proyek, lalu muat ulang halaman
        ini:
      </p>
      <code className="mt-3 inline-block rounded-lg bg-amber-950 px-3 py-1.5 font-mono text-xs text-amber-100">
        npm run db:setup
      </code>
    </div>
  );
}

/** Ringkasan data demo yang dirender di sisi server (streaming via Suspense). */
export async function DatabaseStats() {
  const summary = await getDatabaseSummary();

  if (!summary) {
    return <DatabaseUnavailable />;
  }

  const cards = [
    {
      label: "Toko terdaftar",
      value: formatNumber(summary.storeCount),
      unit: "toko",
      hint: "Tersebar di Denpasar Selatan, Bali",
      icon: Store,
    },
    {
      label: "SKU Unilever",
      value: formatNumber(summary.productCount),
      unit: "produk",
      hint: "Lengkap dengan harga & safety stock",
      icon: Package,
    },
    {
      label: "Histori penjualan",
      value: formatNumber(summary.salesHistoryCount),
      unit: "baris",
      hint: "Mingguan, per kombinasi toko × produk",
      icon: ChartColumn,
    },
    {
      label: "Unit terjual",
      value: formatNumber(summary.totalUnitsSold),
      unit: "unit",
      hint: "Akumulasi seluruh toko selama 8 minggu",
      icon: TrendingUp,
    },
  ] as const;

  const period =
    summary.periodStart && summary.periodEnd
      ? `${formatDate(summary.periodStart)} – ${formatDate(summary.periodEnd)}`
      : "—";

  return (
    <div>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {card.label}
              </dt>
              <card.icon className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
            </div>
            <dd className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950">
              {card.value}
              <span className="ml-1.5 text-sm font-semibold text-slate-400">
                {card.unit}
              </span>
            </dd>
            <dd className="mt-1 text-xs text-slate-500">{card.hint}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 px-5 py-4 text-sm text-brand-950 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex items-center gap-2">
          <CalendarRange className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <span>
            <span className="font-semibold">Periode data:</span> {period} (8
            minggu terakhir)
          </span>
        </p>
        <p className="inline-flex items-center gap-2">
          <Users className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <span>
            <span className="font-semibold">Akun demo:</span> {summary.adminCount}{" "}
            Admin · {summary.salesUserCount} Sales Lapangan
          </span>
        </p>
      </div>
    </div>
  );
}

/** Placeholder shimmer saat ringkasan database dimuat. */
export function DatabaseStatsSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-8 w-20 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-32 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="mt-5 h-14 rounded-2xl bg-slate-100" />
    </div>
  );
}

/** Section "Data Demo": bukti bahwa fondasi database & seeding sudah tersambung. */
export function DataDemoSection() {
  return (
    <section
      id="data"
      className="scroll-mt-20 border-b border-slate-200/70 bg-slate-50 py-16 lg:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Data demo langsung dari database"
          title="Fondasi data yang siap dipakai model AI"
          description="Angka di bawah dibaca langsung dari database SQLite proyek ini melalui Prisma — bukan angka statis. Jalankan seeder kapan pun untuk mengembalikan data ke kondisi awal."
        />

        <div className="mt-10">
          <Suspense fallback={<DatabaseStatsSkeleton />}>
            <DatabaseStats />
          </Suspense>
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Database className="size-3.5" aria-hidden="true" />
          Sumber: tabel <code className="font-mono">stores</code>,{" "}
          <code className="font-mono">products</code>,{" "}
          <code className="font-mono">sales_history</code>, dan{" "}
          <code className="font-mono">users</code>
        </p>
      </div>
    </section>
  );
}
