import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/constants";

const FOOTER_LINKS = [
  {
    title: "Navigasi",
    links: [
      { href: "#ikhtisar", label: "Ikhtisar" },
      { href: "#data", label: "Data Demo" },
      { href: "#modul", label: "Modul Aplikasi" },
      { href: "#teknologi", label: "Teknologi AI" },
      { href: "#fondasi", label: "Fondasi Proyek" },
    ],
  },
  {
    title: "Aplikasi",
    links: [
      { href: "/login", label: "Masuk ke Aplikasi" },
      { href: "/login", label: "Ruang Admin (F-01, F-02, F-07)" },
      { href: "/login", label: "Ruang Sales (F-05, F-06)" },
    ],
  },
] as const;

/** Footer situs publik. */
export function SiteFooter() {
  return (
    <footer className="bg-slate-950 text-slate-300">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div className="max-w-sm space-y-4">
          <Logo variant="light" />
          <p className="text-sm leading-relaxed text-slate-400">
            {APP_DESCRIPTION}. {APP_NAME} membantu distributor General Trade
            mencegah kekosongan stok dan menekan biaya perjalanan sales.
          </p>
        </div>

        {FOOTER_LINKS.map((group) => (
          <div key={group.title}>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">
              {group.title}
            </h3>
            <ul className="mt-4 space-y-2.5">
              {group.links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-slate-400 transition-colors hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            © 2026 {APP_NAME} — Proyek UAS AI dalam Bisnis (Opsi A). Studi kasus
            Unilever Indonesia, General Trade.
          </p>
          <p>Next.js · Tailwind CSS · Prisma · SQLite · Recharts · Leaflet</p>
        </div>
      </div>
    </footer>
  );
}
