import { Boxes } from "lucide-react";

import { cn } from "@/lib/utils";

type LogoProps = {
  /** Tampilkan latar terang (untuk footer / bagian berlatar biru tua). */
  variant?: "dark" | "light";
  className?: string;
};

/** Logo merek UniStock AI: ikon kotak biru + wordmark. */
export function Logo({ variant = "dark", className }: LogoProps) {
  const isLight = variant === "light";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-brand-500 to-brand-800 text-white shadow-sm shadow-brand-900/20 ring-1 ring-white/20">
        <Boxes className="size-5" aria-hidden="true" />
      </span>
      <span
        className={cn(
          "font-display text-lg font-bold tracking-tight",
          isLight ? "text-white" : "text-slate-900",
        )}
      >
        UniStock{" "}
        <span className={isLight ? "text-accent-400" : "text-brand-600"}>AI</span>
      </span>
    </span>
  );
}
