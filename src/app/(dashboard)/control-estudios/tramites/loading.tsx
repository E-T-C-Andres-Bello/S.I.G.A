import { Skeleton } from "@/components/ui/skeleton";

export default function ControlEstudiosTramitesLoading() {
  return (
    <div className="flex flex-col gap-5 pb-8">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-12 w-72 rounded-2xl" />
        <Skeleton className="h-10 w-44 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <Skeleton className="h-96 w-full rounded-[20px]" />
    </div>
  );
}
