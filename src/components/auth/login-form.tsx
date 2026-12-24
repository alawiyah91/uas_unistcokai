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
    description: "Dashboard KPI, prediksi restock, rute, data master, laporan & ekspor",
    icon: ShieldCheck,
  },
  {
    role: "Sales Lapangan · Rute 1",
    email: "sales@unistock.id",
    password: "Sales@12345",
    description: "Peta rute wilayah Sesetan, Renon, Panjer & Sanur — stok fisik, terjual & order restock",
    icon: UserRound,
  },
  {
    role: "Sales Lapangan · Rute 2",
    email: "sales2@unistock.id",
    password: "Sales@12345",
    description: "Akun sales kedua dengan rute terpisah: Pemogan, Pedungan, Sidakarya & Sanur Kauh",
    icon: UserRound,
  },
];

/** Form login F-01: verifikasi email + kata sandi ke /api/auth/login. */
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
      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="email" className="text-sm font-semibold text-slate-800">
            Email
          </label>
          <div className="relative mt-1.5">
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
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-4 pl-10 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="text-sm font-semibold text-slate-800">
            Kata sandi
          </label>
          <div className="relative mt-1.5">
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
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-12 pl-10 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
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
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:-translate-y-0.5 hover:from-brand-700 hover:to-brand-600 hover:shadow-xl hover:shadow-brand-600/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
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

      <div className="mt-8">
        <div className="flex items-center gap-3 text-[11px] font-bold tracking-[0.14em] text-slate-400 uppercase">
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          Akun demo — klik untuk mengisi
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((account, index) => (
            <button
              key={account.email}
              type="button"
              onClick={() => fillDemoAccount(account)}
              disabled={submitting}
              className={
                "group min-w-0 rounded-2xl border border-slate-200 bg-white/90 p-4 text-left shadow-sm backdrop-blur transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-950/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60 " +
                (index === DEMO_ACCOUNTS.length - 1 && DEMO_ACCOUNTS.length % 2 === 1 ? "sm:col-span-2" : "")
              }
            >
              <span className="flex flex-wrap items-center gap-2.5 text-sm leading-snug font-bold text-slate-900">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-brand-600/10 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <account.icon className="size-4" aria-hidden="true" />
                </span>
                {account.role}
              </span>
              <span className="mt-2 block font-mono text-[11px] leading-relaxed break-all text-slate-600">
                {account.email}
              </span>
              <span className="mt-0.5 block font-mono text-[11px] text-slate-500">
                {account.password}
              </span>
              <span className="mt-2 block text-xs leading-relaxed break-words text-slate-500">
                {account.description}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
