"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  TriangleAlert,
  UserRound,
} from "lucide-react";

type DemoAccount = {
  role: string;
  email: string;
  password: string;
  description: string;
  icon: typeof ShieldCheck;
};

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: "Admin / Supervisor",
    email: "admin@unistock.id",
    password: "Admin@12345",
    description: "Dashboard KPI, prediksi, rute, data master, laporan & ekspor",
    icon: ShieldCheck,
  },
  {
    role: "Sales Lapangan 1",
    email: "sales@unistock.id",
    password: "Sales@12345",
    description: "Rute wilayah Sesetan, Renon, Panjer & Sanur",
    icon: UserRound,
  },
  {
    role: "Sales Lapangan 2",
    email: "sales2@unistock.id",
    password: "Sales@12345",
    description: "Rute terpisah: Pemogan, Pedungan, Sidakarya & Sanur Kauh",
    icon: UserRound,
  },
];

/**
 * Form login FR-01 + akun demo ringkas.
 * Seluruh jarak & tinggi input memakai `clamp(...vh...)` sehingga isi panel
 * login selalu muat dalam SATU layar penuh (tanpa scroll) pada tinggi layar
 * umum (≥ ±620px), dan tetap terbaca pada layar kecil.
 */
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          payload?.error?.message ?? "Gagal masuk. Periksa kembali kredensial Anda.",
        );
        setSubmitting(false);
        return;
      }

      const redirectTo =
        typeof payload?.data?.redirectTo === "string"
          ? payload.data.redirectTo
          : "/";
      // Cukup satu navigasi: replace() sudah memuat data RSC terbaru untuk
      // ruang tujuan, jadi tidak perlu router.refresh() tambahan.
      router.replace(redirectTo);
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.");
      setSubmitting(false);
    }
  }

  function fillDemoAccount(account: DemoAccount) {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
  }

  return (
    <div>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-[clamp(0.55rem,1.9vh,1.6rem)] space-y-[clamp(0.4rem,1.35vh,1.05rem)]"
      >
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] leading-snug text-rose-700"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="email" className="text-[12.5px] font-semibold text-slate-800 sm:text-[13px]">
            Email
          </label>
          <div className="relative mt-1">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@unistock.id"
              className="w-full rounded-xl border border-slate-300 bg-white py-[clamp(0.42rem,1.2vh,0.7rem)] pr-4 pl-10 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="text-[12.5px] font-semibold text-slate-800 sm:text-[13px]">
            Kata sandi
          </label>
          <div className="relative mt-1">
            <LockKeyhole
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Masukkan kata sandi"
              className="w-full rounded-xl border border-slate-300 bg-white py-[clamp(0.42rem,1.2vh,0.7rem)] pr-11 pl-10 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 sm:right-2 sm:size-8"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-[clamp(0.52rem,1.45vh,0.82rem)] text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:-translate-y-0.5 hover:from-brand-700 hover:to-brand-600 hover:shadow-xl hover:shadow-brand-600/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
        >
          {submitting ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Mengarahkan ke ruang Anda...
            </>
          ) : (
            <>
              Masuk ke Aplikasi
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      {/* Akun demo — baris ringkas: ikon + peran/deskripsi di kiri, email & sandi di kanan */}
      <div className="mt-[clamp(0.55rem,1.7vh,1.6rem)]">
        <div className="flex items-center gap-3 text-[9.5px] font-bold tracking-[0.14em] text-slate-400 uppercase sm:text-[10px]">
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          Akun demo — klik untuk mengisi
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
        </div>

        <div className="mt-[clamp(0.3rem,0.95vh,0.8rem)] grid gap-[clamp(0.28rem,0.8vh,0.55rem)]">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => fillDemoAccount(account)}
              disabled={submitting}
              title={`${account.description} — ${account.email} / ${account.password}`}
              className="group grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl border border-slate-200 bg-white/90 px-2.5 py-[clamp(0.3rem,0.95vh,0.6rem)] text-left shadow-sm backdrop-blur transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/30 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60 sm:gap-x-2.5 sm:px-3"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-brand-600/10 transition-colors group-hover:bg-brand-600 group-hover:text-white sm:size-8">
                <account.icon className="size-3.5 sm:size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11.5px] leading-snug font-bold break-words text-slate-900 sm:text-[12.5px]">
                  {account.role}
                </span>
                <span className="block text-[9.5px] leading-snug break-words text-slate-500 sm:text-[10.5px]">
                  {account.description}
                </span>
              </span>
              <span className="shrink-0 text-right font-mono text-[9.5px] leading-snug text-slate-600 sm:text-[10.5px]">
                <span className="block break-all">{account.email}</span>
                <span className="block text-slate-400">{account.password}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
