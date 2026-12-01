import { Skeleton } from "@/components/ui/skeleton";

export default function MencionCoordinationLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando coordinación de mención"
      className="flex flex-col gap-5 pb-8"
    >
      <Skeleton className="h-20 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-52 rounded-[20px] lg:col-span-8" />
        <Skeleton className="h-52 rounded-[20px] lg:col-span-4" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-32 rounded-[20px]" />
        <Skeleton className="h-32 rounded-[20px]" />
        <Skeleton className="h-32 rounded-[20px]" />
        <Skeleton className="h-32 rounded-[20px]" />
      </div>
      <Skeleton className="h-64 w-full rounded-[20px]" />
    </div>
  );
}
