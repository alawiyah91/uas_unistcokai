import { Skeleton } from "@/components/ui/skeleton";

/** Loading state ruang Sales: banner rute, peta, dan daftar kunjungan. */
export default function SalesLoading() {
  return (
    <div
      className="flex w-full flex-1 flex-col space-y-5"
      role="status"
      aria-live="polite"
      aria-label="Memuat rute kunjungan"
    >
      <div className="space-y-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-3 w-full max-w-xl" />
      </div>

      <Skeleton className="h-64 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-50 sm:h-60" />

      <div className="grid gap-4 xl:grid-cols-[1.12fr_1fr]">
        <Skeleton className="h-[520px] rounded-3xl bg-white ring-1 ring-slate-200/80" />
        <Skeleton className="h-[520px] rounded-3xl bg-white ring-1 ring-slate-200/80" />
      </div>
      <span className="sr-only">Memuat rute kunjungan...</span>
    </div>
  );
}
