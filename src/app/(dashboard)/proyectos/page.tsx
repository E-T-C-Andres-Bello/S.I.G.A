import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

export default async function ProyectosRootPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (profile.primaryRole === "estudiante") {
    redirect(
      (profile.currentGradeYear ?? 0) >= 6
        ? "/estudiante"
        : "/estudiante/proyectos"
    );
  }

  if (profile.primaryRole === "docente") {
    redirect("/docente/proyectos");
  }

  if (
    profile.primaryRole === "coordinador_mencion" ||
    profile.primaryRole === "direccion" ||
    profile.primaryRole === "control_estudios"
  ) {
    redirect("/proyectos/coordinacion");
  }

  redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
}
