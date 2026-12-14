import { Skeleton } from "@/components/ui/skeleton";

export default function EstudianteEstudioLoading() {
  return (
    <div className="flex flex-col gap-5 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-6 w-36 rounded-full" />
          <Skeleton className="h-10 w-64 rounded-2xl" />
          <Skeleton className="h-4 w-80 rounded-full" />
        </div>
        <Skeleton className="h-11 w-80 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-[20px] bg-card" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Skeleton className="h-[460px] rounded-[20px] bg-card xl:col-span-5" />
        <div className="flex flex-col gap-4 xl:col-span-7">
          <Skeleton className="h-[220px] rounded-[20px] bg-card" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-[220px] rounded-[20px] bg-card" />
            <Skeleton className="h-[220px] rounded-[20px] bg-card" />
          </div>
        </div>
      </div>
    </div>
  );
}
