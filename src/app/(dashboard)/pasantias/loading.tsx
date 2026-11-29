import { Skeleton } from "@/components/ui/skeleton";

export default function PasantiasLoading() {
  return (
    <div className="space-y-6 pb-8">
      <div className="siga-glass-surface rounded-[24px] border p-6">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-6 w-48 rounded-full" />
          <Skeleton className="h-6 w-32 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-8 w-64 rounded-xl" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl rounded-lg" />
        <div className="mt-5 border-t border-border/60 pt-5">
          <Skeleton className="h-3 w-full rounded-full" />
        </div>
      </div>

      <Skeleton className="h-12 w-full rounded-2xl" />

      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-56 rounded-[24px]" />
        <Skeleton className="h-56 rounded-[24px]" />
      </div>
    </div>
  );
}
