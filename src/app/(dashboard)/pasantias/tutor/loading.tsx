import { Skeleton } from "@/components/ui/skeleton";

export default function TeacherInternshipTutorLoading() {
  return (
    <div className="space-y-6 pb-8">
      <div className="siga-glass-surface rounded-[24px] border p-6">
        <Skeleton className="h-6 w-48 rounded-full" />
        <Skeleton className="mt-3 h-8 w-64 rounded-xl" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl rounded-lg" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-[22px]" />
          <Skeleton className="h-32 rounded-[20px]" />
          <Skeleton className="h-32 rounded-[20px]" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-44 rounded-[24px]" />
          <Skeleton className="h-72 rounded-[24px]" />
        </div>
      </div>
    </div>
  );
}
