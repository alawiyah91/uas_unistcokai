import Link from "next/link";
import { LogIn } from "lucide-react";

import { Logo } from "@/components/brand/logo";

const NAV_LINKS = [
  { href: "#ikhtisar", label: "Ikhtisar" },
  { href: "#modul", label: "Modul" },
  { href: "#teknologi", label: "Teknologi AI" },
  { href: "#data", label: "Data Demo" },
  { href: "#fondasi", label: "Fondasi" },
] as const;

/** Header situs publik dengan navigasi anchor satu halaman + tautan masuk. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a href="#ikhtisar" aria-label="UniStock AI — kembali ke atas" className="rounded-lg">
          <Logo />
        </a>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <LogIn className="size-4" aria-hidden="true" />
          Masuk
        </Link>
      </div>
    </header>
  );
}
