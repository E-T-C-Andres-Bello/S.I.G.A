import { Skeleton } from "@/components/ui/skeleton";

export default function ControlEstudiosHorariosLoading() {
  return (
    <div className="flex flex-col gap-5 pb-8">
      <Skeleton className="h-24 w-full rounded-[20px]" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
      </div>
      <Skeleton className="h-16 w-full rounded-[20px]" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Skeleton className="h-96 rounded-[20px] xl:col-span-4" />
        <Skeleton className="h-96 rounded-[20px] xl:col-span-8" />
      </div>
    </div>
  );
}
