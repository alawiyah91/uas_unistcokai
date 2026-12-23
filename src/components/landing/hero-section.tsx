import Link from "next/link";
import { ArrowRight, Database, LogIn, Route, Sparkles } from "lucide-react";

const PIPELINE_STEPS = [
  {
    icon: Database,
    title: "Data lapangan terkumpul",
    description:
      "Histori penjualan mingguan, sisa stok aktual, dan titik GPS toko/warung.",
    iconClassName: "bg-brand-50 text-brand-600 ring-brand-600/10",
  },
  {
    icon: Sparkles,
    title: "Model AI menghitung",
    description:
      "Weighted Moving Average untuk prediksi permintaan, Nearest Neighbor + Haversine untuk rute.",
    iconClassName: "bg-amber-50 text-amber-600 ring-amber-500/10",
  },
  {
    icon: Route,
    title: "Aksi yang terukur",
    description:
      "Rekomendasi restock berprioritas dan urutan kunjungan dengan jarak tempuh terpendek.",
    iconClassName: "bg-emerald-50 text-emerald-600 ring-emerald-600/10",
  },
] as const;

/** Bagian hero: nilai utama produk + ilustrasi alur kerja AI. */
export function HeroSection() {
  return (
    <section
      id="ikhtisar"
      className="relative scroll-mt-20 overflow-hidden border-b border-slate-200/70 bg-white"
    >
      {/* Dekorasi latar */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="bg-grid-slate absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="absolute -top-24 -right-24 size-[28rem] rounded-full bg-brand-200/40 blur-3xl" />
        <div className="absolute top-40 -left-32 size-80 rounded-full bg-accent-300/30 blur-3xl" />
      </div>

      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:px-8 lg:py-24">
        {/* Kolom kiri: pesan utama */}
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200/80 bg-brand-50/80 px-3.5 py-1.5 text-xs font-semibold text-brand-800">
            <span className="size-1.5 rounded-full bg-accent-500" aria-hidden="true" />
            Opsi A · Sistem Informasi + AI · Unilever Indonesia General Trade
          </span>

          <h1 className="mt-6 text-4xl leading-[1.1] font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.4rem]">
            Prediksi restock tepat,{" "}
            <span className="bg-linear-to-r from-brand-700 via-brand-600 to-brand-500 bg-clip-text text-transparent">
              rute kunjungan sales
            </span>{" "}
            lebih efisien.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            UniStock AI menyatukan data stok warung, histori penjualan, dan
            koordinat toko dalam satu dashboard. Dua fitur AI-nya bekerja nyata
            di backend: memprediksi kebutuhan restock mingguan dan menyusun
            urutan kunjungan sales terpendek.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <LogIn className="size-4" aria-hidden="true" />
              Masuk ke Aplikasi
            </Link>
            <a
              href="#teknologi"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              Jelajahi teknologi AI
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Demo akun: <span className="font-mono text-slate-700">admin@unistock.id</span>{" "}
            (Admin) atau{" "}
            <span className="font-mono text-slate-700">sales@unistock.id</span>{" "}
            (Sales) — kredensial lengkap tersedia di halaman masuk.
          </p>

          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-slate-200 pt-6">
            {[
              { value: "2", label: "fitur AI nyata di backend" },
              { value: "7", label: "entitas database berelasi" },
              { value: "10", label: "toko demo di Denpasar Selatan" },
            ].map((item) => (
              <div key={item.label}>
                <dt className="sr-only">{item.label}</dt>
                <dd className="text-2xl font-extrabold tracking-tight text-slate-950">
                  {item.value}
                </dd>
                <dd className="mt-1 text-xs leading-snug text-slate-500">
                  {item.label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Kolom kanan: ilustrasi alur kerja */}
        <div className="relative min-w-0">
          <div
            aria-hidden="true"
            className="absolute -inset-4 -z-10 rounded-[2.25rem] bg-linear-to-br from-brand-100 via-white to-accent-300/40 blur-2xl"
          />

          <div className="rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-2xl shadow-brand-950/10 backdrop-blur sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-bold tracking-[0.16em] text-slate-500 uppercase">
                Alur kerja UniStock AI
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/15">
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Fondasi siap
              </span>
            </div>

            <ol className="mt-6 space-y-3">
              {PIPELINE_STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="flex gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4"
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-xl ring-1 ${step.iconClassName}`}
                  >
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      <span className="mr-1.5 font-mono text-xs text-slate-400">
                        0{index + 1}
                      </span>
                      {step.title}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-5 overflow-hidden rounded-2xl bg-slate-950 ring-1 ring-slate-800">
              <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
                <span className="size-2.5 rounded-full bg-rose-400/80" aria-hidden="true" />
                <span className="size-2.5 rounded-full bg-amber-400/80" aria-hidden="true" />
                <span className="size-2.5 rounded-full bg-emerald-400/80" aria-hidden="true" />
                <span className="ml-2 font-mono text-[11px] text-slate-400">
                  logika inti
                </span>
              </div>
              <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[11.5px] leading-relaxed break-words whitespace-pre-wrap text-slate-200 sm:text-xs">
                <code>
                  <span className="text-slate-500"># restock</span>
                  {"\n"}
                  <span className="text-accent-300">rekomendasi</span> = max(0,
                  (prediksi + safety_stock) − stok)
                  {"\n\n"}
                  <span className="text-slate-500"># rute kunjungan</span>
                  {"\n"}
                  <span className="text-accent-300">rute</span> = depot → toko
                  terdekat → … → depot
                </code>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
