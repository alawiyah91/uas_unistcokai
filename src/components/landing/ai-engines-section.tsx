import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Gauge,
  MapPinned,
  Route,
} from "lucide-react";

import { SectionHeading } from "@/components/ui/section-heading";

const PRIORITY_RULES = [
  {
    level: "Tinggi",
    rule: "stok saat ini ≤ 20% dari prediksi permintaan",
    dotClassName: "bg-rose-400",
    textClassName: "text-rose-300",
  },
  {
    level: "Sedang",
    rule: "stok saat ini 21% – 50% dari prediksi permintaan",
    dotClassName: "bg-amber-400",
    textClassName: "text-amber-300",
  },
  {
    level: "Rendah",
    rule: "stok saat ini > 50% dari prediksi permintaan",
    dotClassName: "bg-emerald-400",
    textClassName: "text-emerald-300",
  },
] as const;

const ROUTE_OUTPUTS = [
  "Urutan kunjungan optimal: depot → toko 1 → toko 2 → … → depot",
  "Perbandingan jarak rute awal/acak terhadap rute optimal",
  "Persentase penghematan jarak tempuh dari optimasi",
] as const;

/** Section "Teknologi AI": spesifikasi dua fitur AI yang berjalan di backend. */
export function AiEnginesSection() {
  return (
    <section
      id="teknologi"
      className="relative scroll-mt-20 overflow-hidden bg-slate-950 py-16 lg:py-24"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
        <div className="absolute -top-32 left-1/4 size-96 rounded-full bg-brand-600/25 blur-3xl" />
        <div className="absolute -right-24 bottom-0 size-96 rounded-full bg-accent-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Teknologi AI"
          tone="dark"
          title="Dua model AI yang dihitung nyata di backend"
          description="Tanpa nilai acak atau simulasi statis. Model prediksi restock (F-04) dan optimasi rute (F-05) sudah berjalan di backend — hasilnya tampil di dashboard Admin dan peta rute Sales."
        />

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {/* Fitur AI 1 — Demand Forecasting */}
          <article className="flex min-w-0 flex-col rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-accent-400/15 px-3 py-1 text-[11px] font-bold tracking-wider text-accent-300 uppercase ring-1 ring-accent-400/25">
                Fitur AI 1
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/25">
                <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Backend aktif
              </span>
            </div>

            <div className="mt-6 flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-950/40">
                <BrainCircuit className="size-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-xl font-bold text-white sm:text-2xl">
                  Prediksi Kebutuhan Restock
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  Input: histori penjualan mingguan per toko &amp; produk (minimal
                  4–8 minggu) ditambah sisa stok aktual saat ini.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {["Weighted Moving Average", "Linear Regression", "MAE"].map(
                (method) => (
                  <span
                    key={method}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-slate-200"
                  >
                    {method}
                  </span>
                ),
              )}
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Rumus rekomendasi restock
              </p>
              <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-slate-100 sm:text-[13px]">
                <code>
                  {"rekomendasi_restock = "}
                  <span className="text-accent-300">max</span>
                  {"(0,\n  (prediksi_permintaan + safety_stock) − stok_saat_ini)"}
                </code>
              </pre>
            </div>

            <ul className="mt-6 space-y-3">
              {PRIORITY_RULES.map((item) => (
                <li key={item.level} className="flex items-start gap-3 text-sm">
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${item.dotClassName}`}
                    aria-hidden="true"
                  />
                  <p className="text-slate-300">
                    <span className={`font-bold ${item.textClassName}`}>
                      Prioritas {item.level}:
                    </span>{" "}
                    {item.rule}
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <Gauge className="mt-0.5 size-5 shrink-0 text-accent-400" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-slate-300">
                <span className="font-semibold text-white">Evaluasi model:</span>{" "}
                Mean Absolute Error (MAE) membandingkan hasil prediksi minggu
                sebelumnya terhadap penjualan aktual minggu tersebut.
              </p>
            </div>
          </article>

          {/* Fitur AI 2 — Route Optimization */}
          <article className="flex min-w-0 flex-col rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-accent-400/15 px-3 py-1 text-[11px] font-bold tracking-wider text-accent-300 uppercase ring-1 ring-accent-400/25">
                Fitur AI 2
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/25">
                <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Backend aktif
              </span>
            </div>

            <div className="mt-6 flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-emerald-400 to-emerald-700 text-white shadow-lg shadow-emerald-950/40">
                <Route className="size-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-xl font-bold text-white sm:text-2xl">
                  Optimasi Rute Kunjungan Sales
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  Input: titik koordinat depot distribusi beserta daftar toko
                  berprioritas Tinggi dan Sedang.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {["Nearest Neighbor Heuristic", "TSP", "Haversine (km)"].map(
                (method) => (
                  <span
                    key={method}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-slate-200"
                  >
                    {method}
                  </span>
                ),
              )}
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Pola rute
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-100 sm:text-[13px]">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/20 px-2.5 py-1.5 text-brand-200 ring-1 ring-brand-400/30">
                  <MapPinned className="size-3.5" aria-hidden="true" />
                  Depot
                </span>
                {["Toko 1", "Toko 2", "…"].map((store) => (
                  <span key={store} className="inline-flex items-center gap-2">
                    <ArrowRight className="size-3.5 text-slate-500" aria-hidden="true" />
                    <span className="rounded-lg bg-white/10 px-2.5 py-1.5 ring-1 ring-white/10">
                      {store}
                    </span>
                  </span>
                ))}
                <span className="inline-flex items-center gap-2">
                  <ArrowRight className="size-3.5 text-slate-500" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-400/15 px-2.5 py-1.5 text-accent-200 ring-1 ring-accent-400/30">
                    <MapPinned className="size-3.5" aria-hidden="true" />
                    Depot
                  </span>
                </span>
              </div>
            </div>

            <ul className="mt-6 space-y-3">
              {ROUTE_OUTPUTS.map((output) => (
                <li key={output} className="flex items-start gap-3 text-sm">
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="text-slate-300">{output}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <MapPinned className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-slate-300">
                <span className="font-semibold text-white">Jarak permukaan bumi:</span>{" "}
                setiap pasangan titik dihitung dengan rumus Haversine (radius
                bumi 6.371 km), lalu Nearest Neighbor memilih toko terdekat
                berikutnya.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
