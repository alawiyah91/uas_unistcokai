import {
  BrainCircuit,
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Route,
  Settings2,
  ShieldCheck,
} from "lucide-react";

import { SectionHeading } from "@/components/ui/section-heading";
import { cn } from "@/lib/utils";

/**
 * Status modul:
 * - "available"     : sudah tersedia dan dapat digunakan di aplikasi
 * - "backend-ready" : mesin backend + endpoint API sudah berjalan, UI menyusul
 * - "planned"       : belum diimplementasikan
 */
type ModuleStatus = "available" | "backend-ready" | "planned";

type ModuleItem = {
  id: string;
  title: string;
  roles: string;
  description: string;
  icon: typeof ShieldCheck;
  /** Apakah modul ini mengandalkan fitur AI. */
  isAi?: boolean;
  status: ModuleStatus;
  /** Teks status khusus modul; bila kosong memakai STATUS_LABELS[status]. */
  statusLabel?: string;
  /** Ukuran kartu pada grid desktop (6 kolom). */
  spanClassName: string;
};

const STATUS_LABELS: Record<ModuleStatus, string> = {
  planned: "Direncanakan pada tahap pengembangan berikutnya",
  "backend-ready": "Backend AI & endpoint API siap — UI menyusul",
  available: "Tersedia dan dapat digunakan di aplikasi",
};

const STATUS_BADGES: Partial<Record<ModuleStatus, string>> = {
  available: "Tersedia",
  "backend-ready": "Backend siap",
};

const MODULES: ModuleItem[] = [
  {
    id: "F-01",
    title: "Autentikasi (Login/Logout)",
    roles: "Admin & Sales",
    description:
      "Masuk sesuai hak akses menggunakan email dan kata sandi yang tersimpan dalam bentuk hash bcrypt.",
    icon: ShieldCheck,
    status: "available",
    statusLabel: "Tersedia — login dengan hak akses Admin & Sales",
    spanClassName: "lg:col-span-3",
  },
  {
    id: "F-02",
    title: "Dashboard Analitik & KPI",
    roles: "Admin",
    description:
      "Ringkasan jumlah toko, produk kritis (OOS), total rekomendasi restock, serta grafik perbandingan stok dan permintaan.",
    icon: LayoutDashboard,
    status: "available",
    statusLabel: "Tersedia — KPI, grafik Recharts, dan MAE di ruang Admin",
    spanClassName: "lg:col-span-3",
  },
  {
    id: "F-03",
    title: "Manajemen Data Master",
    roles: "Admin",
    description:
      "Tambah, ubah, dan hapus data toko (termasuk koordinat lat/long), produk SKU Unilever, dan akun sales.",
    icon: Settings2,
    status: "planned",
    spanClassName: "lg:col-span-3",
  },
  {
    id: "F-04",
    title: "AI Prediksi Restock",
    roles: "Admin",
    description:
      "Prediksi kebutuhan restock mingguan per toko dengan Weighted Moving Average, lengkap dengan evaluasi akurasi model (MAE).",
    icon: BrainCircuit,
    isAi: true,
    status: "available",
    statusLabel: "Tersedia — WMA + MAE di dashboard Admin & endpoint API",
    spanClassName: "lg:col-span-3",
  },
  {
    id: "F-05",
    title: "AI Optimasi Rute Sales",
    roles: "Admin & Sales",
    description:
      "Urutan kunjungan toko prioritas tinggi & sedang dengan total jarak tempuh terpendek.",
    icon: Route,
    isAi: true,
    status: "available",
    statusLabel: "Tersedia — peta Leaflet + Nearest Neighbor & Haversine",
    spanClassName: "lg:col-span-2",
  },
  {
    id: "F-06",
    title: "Pencatatan Kunjungan",
    roles: "Sales",
    description:
      "Perbarui sisa stok aktual di warung, catat jumlah barang yang dipesan, dan tandai kunjungan selesai.",
    icon: ClipboardCheck,
    status: "available",
    statusLabel: "Tersedia — stok aktual, order restock & tanda selesai di ruang Sales",
    spanClassName: "lg:col-span-2",
  },
  {
    id: "F-07",
    title: "Laporan & Ekspor Data",
    roles: "Admin",
    description:
      "Tinjau riwayat kunjungan dan hasil prediksi, lalu ekspor laporan dalam format CSV atau cetak.",
    icon: FileSpreadsheet,
    status: "available",
    statusLabel: "Tersedia — laporan, ekspor CSV & cetak di ruang Admin",
    spanClassName: "lg:col-span-2",
  },
];

/** Section "Modul Aplikasi": peta fitur F-01 s.d. F-07 sesuai PRD. */
export function ModulesSection() {
  return (
    <section
      id="modul"
      className="scroll-mt-20 border-b border-slate-200/70 bg-white py-16 lg:py-24"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Modul aplikasi"
          title="Tujuh modul, dua di antaranya ditenagai AI"
          description="Login, dashboard analitik Admin, peta rute + pencatatan kunjungan Sales, serta laporan & ekspor CSV sudah dapat digunakan. Modul manajemen data master (F-03) menyusul pada tahap berikutnya."
        />

        <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          {MODULES.map((module) => (
            <li
              key={module.id}
              className={cn(
                "group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg hover:shadow-brand-950/5",
                module.status !== "planned" && "border-emerald-200/80",
                module.spanClassName,
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-semibold text-slate-400">
                  {module.id}
                </span>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {STATUS_BADGES[module.status] ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-800 uppercase">
                      {STATUS_BADGES[module.status]}
                    </span>
                  ) : null}
                  {module.isAi ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase">
                      Fitur AI
                    </span>
                  ) : null}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {module.roles}
                  </span>
                </div>
              </div>

              <div className="mt-5 flex items-start gap-3.5">
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl ring-1",
                    module.isAi
                      ? "bg-brand-600 text-white ring-brand-700/30 shadow-sm shadow-brand-600/25"
                      : "bg-brand-50 text-brand-600 ring-brand-600/10",
                  )}
                >
                  <module.icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {module.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {module.description}
                  </p>
                </div>
              </div>

              <p className="mt-5 flex items-center gap-1.5 border-t border-slate-100 pt-4 text-xs font-medium text-slate-500">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    module.status !== "planned"
                      ? "bg-emerald-500"
                      : "bg-slate-300",
                  )}
                  aria-hidden="true"
                />
                {module.statusLabel ?? STATUS_LABELS[module.status]}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
