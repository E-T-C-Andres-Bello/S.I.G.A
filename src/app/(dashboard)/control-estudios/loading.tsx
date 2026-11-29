import { Skeleton } from "@/components/ui/skeleton";

export default function ControlEstudiosLoading() {
  return (
    <div className="flex flex-col gap-6 pb-8">
      <Skeleton className="h-44 w-full rounded-[20px]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-[20px] lg:col-span-7" />
        <Skeleton className="h-80 rounded-[20px] lg:col-span-5" />
      </div>
    </div>
  );
}
