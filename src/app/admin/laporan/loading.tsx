import { Skeleton } from "@/components/ui/skeleton";

/** Loading state halaman Laporan & Ekspor. */
export default function LaporanLoading() {
  return (
    <div
      className="mx-auto w-full max-w-7xl space-y-5 2xl:max-w-[88rem]"
      role="status"
      aria-live="polite"
      aria-label="Memuat laporan"
    >
      <Skeleton className="h-52 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-50 sm:h-44" />
      <Skeleton className="h-28 rounded-3xl bg-white ring-1 ring-slate-200/80" />
      <Skeleton className="h-56 rounded-3xl bg-white ring-1 ring-slate-200/80" />
      <Skeleton className="h-96 rounded-3xl bg-white ring-1 ring-slate-200/80" />
      <span className="sr-only">Memuat laporan operasional...</span>
    </div>
  );
}
