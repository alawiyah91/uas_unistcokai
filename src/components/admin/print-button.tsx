"use client";

import { Printer } from "lucide-react";

import { cn } from "@/lib/utils";

type PrintButtonProps = {
  /** "onDark" dipakai saat tombol berada di atas banner biru. */
  variant?: "primary" | "onDark";
};

/** Tombol cetak laporan (F-07) — memanggil dialog cetak browser. */
export function PrintButton({ variant = "primary" }: PrintButtonProps) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 print:hidden",
        variant === "onDark"
          ? "bg-white text-brand-700 shadow-lg shadow-brand-950/20 hover:-translate-y-0.5 hover:bg-brand-50 hover:shadow-xl focus-visible:outline-white active:translate-y-0"
          : "bg-brand-600 text-white shadow-sm shadow-brand-600/25 hover:bg-brand-700 focus-visible:outline-brand-600",
      )}
    >
      <Printer className="size-4" aria-hidden="true" />
      Cetak Laporan
    </button>
  );
}
