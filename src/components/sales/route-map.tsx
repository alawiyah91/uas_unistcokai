"use client";

import dynamic from "next/dynamic";

import type { VisitRouteItem } from "@/lib/routing/types";

// Leaflet hanya berjalan di browser -> muat komponen peta secara dinamis (tanpa SSR).
const RouteMapCanvas = dynamic(() => import("./route-map-canvas"), {
  ssr: false,
  loading: () => (
    <div
      className="grid h-[440px] w-full animate-pulse place-items-center bg-slate-100 text-sm text-slate-400 sm:h-[520px]"
      role="status"
    >
      Memuat peta rute...
    </div>
  ),
});

/** Pembungkus peta rute Leaflet (client-only). */
export function RouteMap({ route }: { route: VisitRouteItem }) {
  return <RouteMapCanvas route={route} />;
}
