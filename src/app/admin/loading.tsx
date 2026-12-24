import { Skeleton } from "@/components/ui/skeleton";

/** Loading state dashboard Admin: banner, 4 KPI, grafik + kartu prioritas. */
export default function AdminLoading() {
  return (
    <div
      className="mx-auto w-full max-w-7xl space-y-6 2xl:max-w-[88rem]"
      role="status"
      aria-live="polite"
      aria-label="Memuat dashboard analitik"
    >
      <Skeleton className="h-52 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-50 sm:h-44" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton
            key={index}
            className="h-36 rounded-3xl bg-white ring-1 ring-slate-200/80"
          />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-3xl bg-white ring-1 ring-slate-200/80 xl:col-span-2" />
        <Skeleton className="h-96 rounded-3xl bg-white ring-1 ring-slate-200/80" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-3xl bg-white ring-1 ring-slate-200/80 xl:col-span-2" />
        <Skeleton className="h-80 rounded-3xl bg-white ring-1 ring-slate-200/80" />
      </div>
      <span className="sr-only">Memuat dashboard analitik...</span>
    </div>
  );
}
