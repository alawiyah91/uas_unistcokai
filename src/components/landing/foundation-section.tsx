import {
  ChartColumn,
  Database,
  FolderTree,
  Layers,
  Map,
  Palette,
  ShieldCheck,
  Terminal,
} from "lucide-react";

import { SectionHeading } from "@/components/ui/section-heading";
import { DEPOT } from "@/lib/constants";

const TECH_STACK = [
  {
    name: "Next.js 16 · App Router",
    role: "Full-stack React — halaman, API route, dan server action dalam satu proyek.",
    icon: Layers,
  },
  {
    name: "Tailwind CSS 4",
    role: "Styling utility-first untuk antarmuka yang responsif dan konsisten.",
    icon: Palette,
  },
  {
    name: "Prisma ORM 6 + SQLite",
    role: "Skema bertipe, migrasi berversi, dan database file lokal tanpa server.",
    icon: Database,
  },
  {
    name: "Recharts",
    role: "Grafik analitik perbandingan stok dan permintaan di dashboard.",
    icon: ChartColumn,
  },
  {
    name: "Leaflet.js",
    role: "Peta interaktif rute kunjungan tanpa API key berbayar.",
    icon: Map,
  },
  {
    name: "TypeScript + bcryptjs",
    role: "Kode bertipe ketat dan kata sandi pengguna tersimpan sebagai hash.",
    icon: ShieldCheck,
  },
] as const;

const DATABASE_ENTITIES = [
  {
    table: "users",
    description: "Akun Admin & Sales Lapangan dengan kata sandi ter-hash.",
    relation: "role · email unik",
  },
  {
    table: "stores",
    description: "Toko/warung beserta alamat dan koordinat GPS-nya.",
    relation: "assigned_sales_id → users",
  },
  {
    table: "products",
    description: "SKU Unilever, kategori, harga satuan, dan safety stock.",
    relation: "sku_code unik",
  },
  {
    table: "sales_history",
    description: "Histori penjualan mingguan per kombinasi toko × produk.",
    relation: "store_id, product_id",
  },
  {
    table: "restock_predictions",
    description: "Hasil prediksi WMA, rekomendasi restock, prioritas, dan MAE.",
    relation: "store_id, product_id",
  },
  {
    table: "visit_routes",
    description: "Rute kunjungan harian sales: jarak awal vs jarak optimal.",
    relation: "sales_id → users",
  },
  {
    table: "visit_route_stops",
    description: "Urutan kunjungan toko dalam rute beserta jarak antar titik.",
    relation: "route_id, store_id",
  },
  {
    table: "visit_stop_items",
    description:
      "Stok aktual & order restock per produk saat kunjungan sales (pendukung F-06).",
    relation: "stop_id, product_id",
  },
] as const;

const FOLDER_TREE = `unistock-ai/
├─ prisma/
│  ├─ schema.prisma    # 7 tabel inti + visit_stop_items
│  ├─ seed.ts          # orkestrator seeder
│  ├─ seed/data/       # users, stores, products
│  ├─ seed/lib/        # PRNG + simulator jualan
│  ├─ migrations/      # riwayat migrasi SQLite
│  └─ dev.db           # database SQLite lokal
├─ src/
│  ├─ app/             # publik, login, admin, sales, api
│  ├─ components/      # brand, layout, auth, admin, sales, ui
│  └─ lib/             # auth, forecasting, routing, reporting
├─ .env.example
└─ package.json`;

const QUICK_START_STEPS = [
  { comment: "1. Pasang dependensi", command: "npm install" },
  { comment: "2. Buat database + isi data demo", command: "npm run db:setup" },
  { comment: "3. Jalankan server pengembangan", command: "npm run dev" },
] as const;

/** Section "Fondasi Proyek": tech stack, skema database, struktur folder, cara menjalankan. */
export function FoundationSection() {
  return (
    <section
      id="fondasi"
      className="scroll-mt-20 border-b border-slate-200/70 bg-white py-16 lg:py-24"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Fondasi proyek"
          title="Struktur rapi, skema lengkap, data demo terisi"
          description="Arsitektur modular: satu skema Prisma, layanan domain terpisah (forecasting, routing, reporting), dan antarmuka bergaya biru korporat Unilever."
        />

        {/* Tech stack */}
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TECH_STACK.map((tech) => (
            <li
              key={tech.name}
              className="flex gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-600 ring-1 ring-slate-200">
                <tech.icon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">{tech.name}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                  {tech.role}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          {/* Skema database */}
          <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900">
                Tujuh entitas inti + 1 tabel pendukung
              </h3>
              <span className="rounded-full bg-brand-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-brand-700 ring-1 ring-brand-600/10">
                prisma/schema.prisma
              </span>
            </div>

            <ul className="mt-5 divide-y divide-slate-100">
              {DATABASE_ENTITIES.map((entity, index) => (
                <li
                  key={entity.table}
                  className="flex flex-col gap-1.5 py-3.5 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="flex min-w-0 items-center gap-3 sm:w-56 sm:shrink-0">
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 font-mono text-[11px] font-semibold text-slate-500">
                      {index + 1}
                    </span>
                    <code className="truncate font-mono text-[13px] font-semibold text-brand-700">
                      {entity.table}
                    </code>
                  </div>
                  <p className="flex-1 text-[13px] leading-relaxed text-slate-600">
                    {entity.description}
                  </p>
                  <span className="self-start rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 sm:self-center">
                    {entity.relation}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-600 ring-1 ring-slate-200/70">
              <Map className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
              <p>
                <span className="font-semibold text-slate-900">
                  Titik awal optimasi rute:
                </span>{" "}
                {DEPOT.name} — {DEPOT.address} ({DEPOT.latitude}, {DEPOT.longitude}).
              </p>
            </div>
          </div>

          {/* Struktur folder + quick start */}
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                <FolderTree className="size-4 text-brand-600" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Struktur folder proyek
                </h3>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-[11.5px] leading-relaxed text-slate-700">
                <code>{FOLDER_TREE}</code>
              </pre>
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 shadow-sm">
              <div className="flex items-center gap-2 border-b border-white/10 px-5 py-3.5">
                <Terminal className="size-4 text-accent-400" aria-hidden="true" />
                <h3 className="text-sm font-bold text-white">
                  Menjalankan di lokal
                </h3>
              </div>
              <div className="space-y-3 p-5 font-mono text-xs leading-relaxed">
                {QUICK_START_STEPS.map((step) => (
                  <div key={step.command}>
                    <p className="text-slate-500"># {step.comment}</p>
                    <p className="mt-0.5 text-slate-100">
                      <span className="mr-1.5 text-accent-400">$</span>
                      {step.command}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
