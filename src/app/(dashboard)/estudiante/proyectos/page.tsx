import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { StudentSocioproductiveProjectView } from "@/components/estudiante/StudentSocioproductiveProjectView";
import { getStudentPestWorkspace } from "@/features/proyectos/projects-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

export const metadata: Metadata = {
  title: 'Proyecto Socioproductivo (PEST) · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function EstudianteProyectosPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (profile.primaryRole !== "estudiante") {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/estudiante");
  }

  if ((profile.currentGradeYear ?? 0) >= 6) {
    redirect("/estudiante");
  }

  const initialData = await getStudentPestWorkspace(profile);
  if (initialData.isGraduatingSixthYear) {
    redirect("/estudiante");
  }

  return <StudentSocioproductiveProjectView initialData={initialData} />;
}
