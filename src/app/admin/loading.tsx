import { Skeleton } from "@/components/ui/skeleton";

/** Loading state dashboard Admin: banner, 4 KPI, grafik + kartu prioritas. */
export default function AdminLoading() {
  return (
    <div
      className="flex w-full flex-1 flex-col space-y-6"
      role="status"
      aria-live="polite"
      aria-label="Memuat dashboard analitik"
    >
      <Skeleton className="h-52 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-50 sm:h-44" />

      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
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
