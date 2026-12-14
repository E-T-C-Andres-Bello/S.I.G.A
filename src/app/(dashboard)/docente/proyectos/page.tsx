import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { DocentePestProjectsView } from "@/components/docente/DocentePestProjectsView";
import { getTeacherPestWorkspace } from "@/features/proyectos/projects-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Tutoría de Proyectos PEST · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function DocenteProyectosPage() {
  const profile = await getAuthenticatedDashboardContext();
  if (!canRoleAccessDashboardPath(profile.primaryRole, "/docente/proyectos")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/");
  }

  const initialData = await getTeacherPestWorkspace(profile);
  return <DocentePestProjectsView initialData={initialData} />;
}
