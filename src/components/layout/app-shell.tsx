"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Database,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Map,
  MapPin,
  Menu,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { cn } from "@/lib/utils";

type ShellVariant = "admin" | "sales";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Judul halaman yang tampil di topbar desktop. */
  title: string;
};

const NAV_BY_VARIANT: Record<ShellVariant, NavItem[]> = {
  admin: [
    {
      href: "/admin",
      label: "Dashboard Analitik",
      title: "Dashboard Analitik",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      href: "/admin/master",
      label: "Data Master",
      title: "Manajemen Data Master",
      icon: Database,
    },
    {
      href: "/admin/laporan",
      label: "Laporan & Ekspor",
      title: "Laporan & Ekspor",
      icon: FileText,
    },
    {
      href: "/admin/riwayat",
      label: "Riwayat & Aktivitas",
      title: "Riwayat & Aktivitas",
      icon: History,
    },
  ],
  sales: [
    {
      href: "/sales",
      label: "Rute Kunjungan",
      title: "Rute Kunjungan",
      icon: Map,
      exact: true,
    },
  ],
};

const VARIANT_LABEL: Record<ShellVariant, string> = {
  admin: "Ruang Admin",
  sales: "Ruang Sales",
};

const VARIANT_TIP: Record<ShellVariant, string> = {
  admin:
    "Jalankan prediksi restock terlebih dahulu, lalu buat rute kunjungan harian untuk Sales.",
  sales:
    "Perbarui stok aktual dan order restock di setiap toko agar prediksi berikutnya makin akurat.",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

type AppShellProps = {
  variant: ShellVariant;
  user: { name: string; email: string; role: Role };
  children: ReactNode;
};

/**
 * Kerangka halaman dalam aplikasi (setelah login): sidebar di desktop,
 * header + menu lipat di mobile. Chrome disembunyikan saat mode cetak.
 */
export function AppShell({ variant, user, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = NAV_BY_VARIANT[variant];
  // Tidak ada situs publik lagi: logo mengarah ke ruang pengguna sendiri.
  const homeHref = variant === "admin" ? "/admin" : "/sales";

  const isActive = (item: NavItem) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const activeItem =
    navItems.find((item) => isActive(item)) ?? navItems[0];

  function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    // Logout satu langkah: server menghapus cookie sesi lalu langsung
    // mengalihkan (HTTP 303) ke /login — tanpa menunggu fetch + navigasi
    // client terpisah sehingga tidak ada jeda "loading" yang lama.
    window.location.replace("/api/auth/logout");
  }

  const userCard = (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm backdrop-blur">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-600 to-brand-400 text-xs font-bold text-white shadow-md shadow-brand-600/25 ring-2 ring-white">
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug font-semibold text-slate-900">
            {user.name}
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
            {ROLE_LABELS[user.role]}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogOut className="size-3.5" aria-hidden="true" />
        {loggingOut ? "Keluar..." : "Keluar"}
      </button>
    </div>
  );

  const tipCard = (
    <div className="rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-brand-50/60 to-white p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-brand-700 uppercase">
        <Sparkles className="size-3.5" aria-hidden="true" />
        Tips
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
        {VARIANT_TIP[variant]}
      </p>
    </div>
  );

  const renderNav = (onNavigate?: () => void) => (
    <nav aria-label="Navigasi aplikasi" className="space-y-1.5">
      {navItems.map((item) => {
        const active = isActive(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-all duration-200",
              active
                ? "bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-lg shadow-brand-600/25"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
            )}
          >
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
                active
                  ? "bg-white/15 text-white"
                  : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-brand-600",
              )}
            >
              <item.icon className="size-4" aria-hidden="true" />
            </span>
            <span className="flex-1">{item.label}</span>
            {active ? (
              <span
                className="size-1.5 rounded-full bg-accent-400 shadow-[0_0_0_3px_rgba(255,212,59,0.25)]"
                aria-hidden="true"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-slate-50 lg:flex">
      {/* Sidebar desktop — dapat digulir vertikal agar menu & kartu akun tidak
          pernah terpotong pada layar pendek */}
      {/* Lebar sidebar menyesuaikan perangkat: 16rem pada laptop kecil (lg),
          18rem pada layar besar (xl+) agar area konten selalu lega. */}
      <aside className="scrollbar-slim fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-x-hidden overflow-y-auto border-r border-slate-200/80 bg-white px-4 py-6 lg:flex xl:w-72 xl:px-5 print:hidden">
        {/* Dekorasi latar sidebar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-64 bg-gradient-to-b from-brand-50 via-white to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 size-52 rounded-full bg-brand-200/40 blur-3xl"
        />

        <div className="relative">
          <Link
            href={homeHref}
            className="inline-flex rounded-xl px-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
            aria-label={`UniStock AI — ${VARIANT_LABEL[variant]}`}
          >
            <Logo />
          </Link>

          <div className="mt-7 flex items-center gap-2 px-1">
            <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
            <span className="text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
              {VARIANT_LABEL[variant]}
            </span>
            <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          </div>

          <div className="mt-3">{renderNav()}</div>
        </div>

        <div className="relative mt-auto space-y-3 pt-6">
          {tipCard}
          {userCard}
          <p className="px-1 text-center text-[10px] font-medium text-slate-400">
            UniStock AI · v2.0 · PRD aligned
          </p>
        </div>
      </aside>

      <div className="flex min-h-dvh w-full min-w-0 flex-1 flex-col lg:pl-64 xl:pl-72 print:pl-0">
        {/* Header mobile */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur-xl lg:hidden print:hidden">
          <Link
            href={homeHref}
            aria-label={`UniStock AI — ${VARIANT_LABEL[variant]}`}
            className="rounded-xl"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-brand-600 to-brand-400 text-[11px] font-bold text-white shadow-sm shadow-brand-600/25">
              {initials(user.name)}
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
              className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              {mobileOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {mobileOpen ? (
          <div
            id="mobile-nav"
            className="scrollbar-slim animate-rise max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-slate-200 bg-gradient-to-b from-brand-50/60 via-white to-white px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg shadow-slate-950/5 lg:hidden print:hidden"
          >
            {renderNav(() => setMobileOpen(false))}
            <div className="mt-4">{tipCard}</div>
            <div className="mt-3">{userCard}</div>
          </div>
        ) : null}

        {/* Topbar desktop */}
        <header className="sticky top-0 z-30 hidden min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200/70 bg-white/85 px-6 py-2.5 backdrop-blur-xl lg:flex xl:px-8 print:hidden">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-brand-600/10">
              <activeItem.icon className="size-4" aria-hidden="true" />
            </span>
            <p className="text-sm leading-snug font-semibold break-words text-slate-800">
              {activeItem.title}
            </p>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <p className="text-xs leading-snug font-medium break-words text-slate-400">
              UniStock AI · {VARIANT_LABEL[variant]}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-600">
              <MapPin className="size-3.5 shrink-0 text-brand-600" aria-hidden="true" />
              Denpasar Selatan · WITA
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap text-emerald-700 ring-1 ring-emerald-600/10">
              <span className="relative flex size-1.5" aria-hidden="true">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
              </span>
              Sistem aktif
            </span>
          </div>
        </header>

        {/* Latar dekoratif lembut di belakang konten. Main memakai flex-col +
            flex-1 agar setiap halaman dapat memenuhi seluruh lebar & tinggi
            area konten (full-bleed), bukan kotak terpusat dengan margin. */}
        <div className="relative flex flex-1 flex-col">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-brand-50/70 via-slate-50/40 to-transparent print:hidden"
          />
          <main className="relative flex w-full flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:p-0">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
