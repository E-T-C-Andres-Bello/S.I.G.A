import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { DocenteNotasView } from "@/features/docente/components/DocenteNotasView";
import { getDocenteNotasPageData } from "@/features/docente/docente-service";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Planilla de Calificaciones MPPE · S.I.G.A. — E.T.C. "Andrés Bello"',
  description:
    'Planilla oficial de calificaciones en escala MPPE 1–20 con auditoría inmutable, ponderación automática y observaciones cualitativas.',
};

export default async function DocenteNotasPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/docente/notas")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const { assignments, momentos, initialGradebook } =
    await getDocenteNotasPageData(profile);

  return (
    <DocenteNotasView
      assignments={assignments}
      momentos={momentos}
      initialGradebook={initialGradebook}
    />
  );
}
