import { redirect } from "next/navigation";

export default async function ControlEstudiosNotasPage({
  searchParams,
}: {
  searchParams: Promise<{
    sectionId?: string;
    momentoId?: string;
    subjectId?: string;
  }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams({ tab: "notas" });
  if (params.sectionId) query.set("sectionId", params.sectionId);
  if (params.momentoId) query.set("momentoId", params.momentoId);
  if (params.subjectId) query.set("subjectId", params.subjectId);

  redirect(`/control-estudios/gestion?${query.toString()}`);
}
