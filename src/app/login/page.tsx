import type { Metadata } from "next";
import { BrainCircuit, MapPinned, Route } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";

// Halaman login sengaja STATIS (tanpa connection()/cookies) agar tersaji
// instan dari cache/CDN — terutama setelah logout. Pengguna yang masih
// memiliki sesi valid sudah diarahkan ke ruangnya oleh Proxy (src/proxy.ts)
// sebelum halaman ini sempat dirender.
//
// Tata letak: FULL SCREEN dalam SATU LAYAR. Di desktop kedua panel mengisi
// tepat satu viewport (h-dvh). Seluruh ukuran vertikal (judul, jarak, input,
// kartu akun demo) memakai clamp(...vh...) sehingga semua tulisan & desain
// terlihat utuh tanpa scroll pada tinggi layar umum (≥ ±620px); pada layar
// yang benar-benar pendek/HP kecil halaman tetap dapat digulir, tidak terpotong.

export const metadata: Metadata = {
  title: "Masuk",
  description:
    "Masuk ke UniStock AI sesuai hak akses: Admin / Supervisor Distribusi atau Sales Lapangan.",
};

const HIGHLIGHTS = [
  {
    icon: BrainCircuit,
    title: "Prediksi restock dengan AI",
    description:
      "Random Forest Regressor + evaluasi MAE/RMSE/MAPE untuk merekomendasikan restock tiap toko dan SKU.",
  },
  {
    icon: Route,
    title: "Rute kunjungan optimal",
    description:
      "Weighted Nearest Neighbor + Haversine memprioritaskan toko berisiko Kritis dan menekan jarak tempuh.",
  },
  {
    icon: MapPinned,
    title: "Peta & pencatatan lapangan",
    description:
      "Sales memperbarui stok fisik, jumlah terjual, order restock, dan status kunjungan (Belum / Selesai / Tertunda).",
  },
] as const;

/** Halaman login FR-01 — satu pintu masuk layar penuh; pengalihan peran ditangani Proxy. */
export default function LoginPage() {
  return (
    <main className="flex min-h-dvh w-full flex-1 flex-col overflow-x-hidden bg-slate-50 lg:grid lg:h-dvh lg:min-h-0 lg:flex-none lg:grid-cols-[1.05fr_1fr] lg:grid-rows-1 lg:overflow-hidden">
      {/* Panel merek (desktop) — mengisi separuh layar penuh; semua teks
          memakai ukuran fluid agar muat satu layar tanpa terpotong */}
      <section className="scrollbar-slim relative hidden min-h-0 bg-gradient-to-br from-slate-950 via-brand-950 to-slate-950 p-[clamp(1.75rem,4.5vh,3.5rem)] text-white lg:flex lg:h-full lg:flex-col lg:justify-between lg:overflow-x-hidden lg:overflow-y-auto">
        {/* overflow-hidden: blob dekoratif tidak menambah area gulir panel */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
          <div className="absolute -top-24 -left-16 size-96 rounded-full bg-brand-600/40 blur-3xl" />
          <div className="absolute right-0 bottom-0 size-96 rounded-full bg-accent-500/10 blur-3xl" />
        </div>

        <div className="relative shrink-0">
          <Logo variant="light" />
        </div>

        <div className="relative my-[clamp(0.75rem,2.2vh,2rem)] max-w-lg">
          <span className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10.5px] leading-snug font-semibold tracking-wide text-brand-100">
            <span className="size-1.5 shrink-0 rounded-full bg-accent-400" />
            Unilever Indonesia · General Trade · Denpasar Selatan
          </span>
          <h2 className="mt-[clamp(0.65rem,2vh,1.5rem)] text-[clamp(1.6rem,4.2vh,2.6rem)] leading-[1.12] font-extrabold tracking-tight">
            Satu ruang kerja untuk{" "}
            <span className="text-accent-400">restock</span> dan{" "}
            <span className="text-accent-400">rute kunjungan</span> sales.
          </h2>
          <p className="mt-[clamp(0.5rem,1.5vh,1.1rem)] text-[clamp(0.82rem,1.85vh,1rem)] leading-relaxed text-slate-300">
            Masuk sesuai peran Anda. Admin mengelola prediksi, rute, dan
            laporan; Sales menjalankan kunjungan dan mencatat stok aktual di
            warung.
          </p>

          <ul className="mt-[clamp(0.75rem,2.3vh,2rem)] space-y-[clamp(0.5rem,1.7vh,1rem)]">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="grid size-[clamp(2.1rem,5vh,2.75rem)] shrink-0 place-items-center rounded-xl bg-gradient-to-br from-white/15 to-white/5 text-accent-300 shadow-lg shadow-slate-950/30 ring-1 ring-white/15 xl:rounded-2xl">
                  <item.icon className="size-[clamp(1rem,2.3vh,1.25rem)]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[clamp(0.8rem,1.95vh,0.9rem)] leading-snug font-bold text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[clamp(0.72rem,1.7vh,0.82rem)] leading-relaxed break-words text-slate-300">
                    {item.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative shrink-0 text-[11px] text-slate-400">
          © 2026 UniStock AI — Proyek UAS AI dalam Bisnis (Opsi A)
        </p>
      </section>

      {/* Panel form login — mengisi sisa layar penuh; konten di tengah vertikal */}
      <section className="scrollbar-slim relative flex min-h-0 flex-1 flex-col justify-center overflow-x-hidden bg-gradient-to-b from-white via-slate-50 to-brand-50/70 px-4 py-[clamp(0.6rem,2.4vh,2.25rem)] sm:px-8 lg:h-full lg:overflow-y-auto lg:px-10 xl:px-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-brand-200/45 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 size-72 rounded-full bg-accent-300/25 blur-3xl" />
        </div>

        <div className="relative mx-auto w-full max-w-md xl:max-w-lg">
          <div className="flex items-center lg:hidden">
            <Logo />
          </div>

          <div className="mt-[clamp(0.55rem,1.8vh,1.75rem)] lg:mt-0">
            <p className="text-[11px] font-bold tracking-[0.18em] text-brand-600 uppercase">
              Masuk ke akun Anda
            </p>
            <h1 className="mt-[clamp(0.25rem,0.8vh,0.5rem)] text-[clamp(1.4rem,4vh,2.05rem)] leading-[1.1] font-extrabold tracking-tight text-slate-950 lg:text-[clamp(1.6rem,4.4vh,2.25rem)]">
              Selamat datang kembali
            </h1>
            <p className="mt-[clamp(0.25rem,0.9vh,0.55rem)] text-[clamp(0.74rem,1.65vh,0.875rem)] leading-relaxed text-slate-600">
              Gunakan email dan kata sandi akun UniStock AI Anda. Anda akan
              diarahkan ke ruang Admin atau Sales sesuai peran.
            </p>
          </div>

          <LoginForm />

          <p className="mt-[clamp(0.45rem,1.5vh,1.25rem)] rounded-lg bg-slate-100 px-3 py-[clamp(0.3rem,0.95vh,0.6rem)] text-[10px] leading-relaxed text-slate-500 sm:text-[10.5px]">
            Keamanan: kata sandi di-hash bcrypt · sesi cookie httpOnly bertanda
            tangan HMAC-SHA256 yang berlaku 8 jam.
          </p>
        </div>
      </section>
    </main>
  );
}
