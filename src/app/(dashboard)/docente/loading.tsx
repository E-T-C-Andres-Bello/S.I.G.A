import { Skeleton } from "@/components/ui/skeleton";

export default function DocenteSectionLoading() {
  return (
    <div className="flex flex-col gap-5 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-72 rounded-2xl" />
          <Skeleton className="h-4 w-96 rounded-full" />
        </div>
        <Skeleton className="h-10 w-40 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-[20px] bg-card" />
        ))}
      </div>

      <Skeleton className="h-[420px] rounded-[20px] bg-card" />
    </div>
  );
}
