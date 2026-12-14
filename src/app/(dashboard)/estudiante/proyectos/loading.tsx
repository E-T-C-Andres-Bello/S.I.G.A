import { Skeleton } from "@/components/ui/skeleton";

export default function EstudianteProyectosLoading() {
  return (
    <div className="flex flex-col gap-5 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-72 rounded-2xl" />
          <Skeleton className="h-4 w-96 rounded-full" />
        </div>
        <Skeleton className="h-10 w-36 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-[20px] bg-card" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Skeleton className="h-[440px] rounded-[20px] bg-card xl:col-span-8" />
        <Skeleton className="h-[440px] rounded-[20px] bg-card xl:col-span-4" />
      </div>
    </div>
  );
}
