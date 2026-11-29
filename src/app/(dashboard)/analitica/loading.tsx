import { Skeleton } from "@/components/ui/skeleton";

export default function AnaliticaLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando centro de analítica"
      className="flex flex-col gap-5 pb-10"
    >
      <Skeleton className="h-24 w-full rounded-[26px]" />

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-[26px] lg:col-span-7" />
        <Skeleton className="h-72 rounded-[26px] lg:col-span-5" />
      </div>

      <Skeleton className="h-64 w-full rounded-[26px]" />
    </div>
  );
}
