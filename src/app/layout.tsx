import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Manrope, Space_Grotesk } from "next/font/google";

import { APP_DESCRIPTION, APP_NAME } from "@/lib/constants";

import "./globals.css";

// Tipografi UniStock AI:
//  - Manrope        → teks antarmuka (body, tabel, form) — bersih & mudah dibaca
//  - Space Grotesk   → judul, angka KPI, dan wordmark — karakter teknis-modern
//  - JetBrains Mono  → kode toko, SKU, dan angka tabular
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — Prediksi Restock & Optimasi Rute Sales`,
    template: `%s | ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  keywords: [
    "UniStock AI",
    "Unilever Indonesia",
    "General Trade",
    "prediksi restock",
    "optimasi rute sales",
    "Random Forest Regressor",
    "days of supply",
    "Weighted Nearest Neighbor",
    "Haversine",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2249eb",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${manrope.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full scroll-smooth`}
    >
      <body className="flex min-h-full flex-col bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
