import type { Metadata } from "next";
import { connection } from "next/server";
import { Building2, Database, Package, UserCog } from "lucide-react";

import { MasterDataManager } from "@/components/admin/master-data-manager";
import { getMasterData } from "@/lib/master/service";
import { formatNumber } from "@/lib/utils";

// Data master dibaca live dari database per request; boleh blocking.
export const instant = false;

export const metadata: Metadata = { title: "Manajemen Data Master" };

/** Halaman Manajemen Data Master (FR-02): CRUD Toko, Produk/SKU, dan Akun Sales. */
export default async function MasterDataPage() {
  await connection();

  const data = await getMasterData();
  const stats = [
    {
      label: "Toko / Warung",
      value: `${data.stores.filter((store) => store.isActive).length} aktif`,
      hint: `${data.stores.length} total terdaftar di Denpasar Selatan`,
      icon: Building2,
      className: "bg-brand-50 text-brand-700 ring-brand-600/10",
    },
    {
      label: "Produk Unilever",
      value: `${data.products.filter((product) => product.isActive).length} SKU aktif`,
      hint: `${data.products.length} total SKU · ${data.categories.length} kategori`,
      icon: Package,
      className: "bg-amber-50 text-amber-800 ring-amber-600/15",
    },
    {
      label: "Akun Pengguna",
      value: `${data.users.filter((user) => user.isActive).length} akun aktif`,
      hint: `${data.users.filter((user) => user.role === "sales" && user.isActive).length} Sales · ${data.users.filter((user) => user.role === "admin" && user.isActive).length} Admin`,
      icon: UserCog,
      className: "bg-violet-50 text-violet-700 ring-violet-600/15",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 2xl:max-w-[88rem]">
      <section className="animate-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6 text-white shadow-xl shadow-brand-950/15 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-400/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/4 size-80 rounded-full bg-brand-300/30 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 flex-1 xl:max-w-2xl">
            <span className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[11px] leading-snug font-bold tracking-[0.16em] text-brand-50 uppercase backdrop-blur">
              <span className="size-1.5 shrink-0 rounded-full bg-accent-400" aria-hidden="true" />
              Data Master · FR-02
            </span>
            <h1 className="mt-4 text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl 2xl:text-[2.35rem]">
              Manajemen Toko, Produk &amp; Akun Sales
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-brand-50/90">
              Tambah, ubah, dan nonaktifkan data master. Penghapusan bersifat
              <span className="font-semibold text-white"> soft delete</span> —
              data tidak pernah dibuang sehingga seluruh riwayat penjualan,
              prediksi, rute, dan kunjungan tetap utuh.
            </p>
          </div>

          {/* Tiga kartu statistik: lebar tetap di xl agar tidak pernah terpotong
              tepi banner; di bawah xl otomatis turun menjadi baris sendiri. */}
          <div className="grid w-full shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-3 xl:w-[30rem]">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="min-w-0 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur"
              >
                <div className="flex items-start gap-2">
                  <span className={`grid size-7 shrink-0 place-items-center rounded-lg ring-1 ${stat.className}`}>
                    <stat.icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <p className="min-w-0 text-[10px] leading-snug font-bold tracking-wide break-words text-brand-50/80 uppercase">
                    {stat.label}
                  </p>
                </div>
                <p className="mt-2 text-lg leading-tight font-bold break-words">{stat.value}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed break-words text-brand-50/75">{stat.hint}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative mt-5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] leading-relaxed text-brand-50/70">
          <Database className="size-3.5 shrink-0" aria-hidden="true" />
          {formatNumber(data.stores.length)} toko · {formatNumber(data.products.length)} SKU · {formatNumber(data.users.length)} akun — setiap perubahan tercatat di Riwayat &amp; Aktivitas.
        </p>
      </section>

      <MasterDataManager initialData={data} />
    </div>
  );
}
