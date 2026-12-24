"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Menyegarkan data halaman Admin secara otomatis (`router.refresh()`) setiap
 * `intervalMs` selama tab terlihat. Dengan begitu pembaruan dari Sales
 * (kunjungan + forecast otomatis) langsung tercermin di dashboard Admin /
 * Supervisor tanpa reload manual. Saat tab kembali aktif, data langsung
 * disegarkan.
 */
export function AutoRefresh({ intervalMs = 15000 }: { intervalMs?: number }) {
  const router = useRouter();
  const [lastSync, setLastSync] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const tick = () => {
      if (!active || document.visibilityState !== "visible") return;
      router.refresh();
      setLastSync(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    };

    const timer = window.setInterval(tick, intervalMs);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") tick();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [intervalMs, router]);

  return (
    <span
      className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-brand-50 backdrop-blur"
      title={`Data dimuat ulang otomatis setiap ${Math.round(intervalMs / 1000)} detik`}
    >
      <span className="relative flex size-1.5" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-70" />
        <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
      </span>
      Live · sinkron otomatis
      {lastSync ? ` · ${lastSync}` : ""}
    </span>
  );
}
