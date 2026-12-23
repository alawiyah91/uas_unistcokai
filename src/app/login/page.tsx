import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, BrainCircuit, MapPinned, Route } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";
import {
  getHomePathForRole,
  getSessionUser,
} from "@/lib/auth/session";

// Halaman ini membaca sesi (cookie) saat request; boleh blocking (tanpa static shell).
export const instant = false;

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
      "Weighted Moving Average + evaluasi MAE untuk merekomendasikan restock tiap toko.",
  },
  {
    icon: Route,
    title: "Rute kunjungan optimal",
    description:
      "Nearest Neighbor Heuristic + Haversine menekan jarak tempuh harian sales.",
  },
  {
    icon: MapPinned,
    title: "Peta & pencatatan lapangan",
    description:
      "Sales memperbarui stok aktual, mencatat order, dan menandai kunjungan selesai.",
  },
] as const;

/** Halaman login F-01 — satu pintu masuk, diarahkan sesuai peran pengguna. */
export default async function LoginPage() {
  await connection();

  const user = await getSessionUser();
  if (user) redirect(getHomePathForRole(user.role));

  return (
    <main className="flex min-h-screen flex-col bg-slate-50 lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Panel merek (desktop) */}
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-slate-950 via-brand-950 to-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
          <div className="absolute -top-24 -left-16 size-96 rounded-full bg-brand-600/40 blur-3xl" />
          <div className="absolute right-0 bottom-0 size-96 rounded-full bg-accent-500/10 blur-3xl" />
        </div>

        <div className="relative">
          <Link href="/" className="inline-flex rounded-xl" aria-label="UniStock AI — beranda">
            <Logo variant="light" />
          </Link>
        </div>

        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-brand-100">
            <span className="size-1.5 rounded-full bg-accent-400" aria-hidden="true" />
            Unilever Indonesia · General Trade · Denpasar Selatan
          </span>
          <h2 className="mt-6 text-4xl leading-[1.12] font-extrabold tracking-tight xl:text-[2.75rem]">
            Satu ruang kerja untuk{" "}
            <span className="text-accent-400">restock</span> dan{" "}
            <span className="text-accent-400">rute kunjungan</span> sales.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-slate-300">
            Masuk sesuai peran Anda. Admin mengelola prediksi, rute, dan
            laporan; Sales menjalankan kunjungan dan mencatat stok aktual di
            warung.
          </p>

          <ul className="mt-9 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-start gap-3.5">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-white/15 to-white/5 text-accent-300 shadow-lg shadow-slate-950/30 ring-1 ring-white/15">
                  <item.icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-white">{item.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-300">
                    {item.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">
          © 2026 UniStock AI — Proyek UAS AI dalam Bisnis (Opsi A)
        </p>
      </section>

      {/* Panel form login */}
      <section className="relative flex flex-1 flex-col justify-center overflow-hidden bg-gradient-to-b from-white via-slate-50 to-brand-50/70 px-4 py-10 sm:px-8 lg:px-12 xl:px-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-brand-200/45 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 size-72 rounded-full bg-accent-300/25 blur-3xl" />
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <Link href="/" aria-label="UniStock AI — beranda">
              <Logo />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Beranda
            </Link>
          </div>

          <div className="mt-8 lg:mt-0">
            <p className="text-xs font-bold tracking-[0.18em] text-brand-600 uppercase">
              Masuk ke akun Anda
            </p>
            <h1 className="mt-2 text-[2rem] leading-tight font-extrabold tracking-tight text-slate-950 sm:text-4xl">
              Selamat datang kembali
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Gunakan email dan kata sandi akun UniStock AI Anda. Anda akan
              diarahkan ke ruang Admin atau Sales sesuai peran.
            </p>
          </div>

          <LoginForm />

          <p className="mt-8 hidden items-center gap-2 text-xs text-slate-500 lg:flex">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <Link href="/" className="font-semibold text-slate-600 hover:text-brand-700">
              Kembali ke halaman utama
            </Link>
          </p>

          <p className="mt-8 rounded-xl bg-slate-100 px-4 py-3 text-[11px] leading-relaxed text-slate-500">
            Keamanan: kata sandi diverifikasi dengan bcrypt dan sesi disimpan
            pada cookie httpOnly bertanda tangan HMAC-SHA256 yang berlaku 8 jam.
          </p>
        </div>
      </section>
    </main>
  );
}
