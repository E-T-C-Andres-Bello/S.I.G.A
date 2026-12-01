import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";
import { DocentePlanificacionView } from "@/features/docente/components/DocentePlanificacionView";
import { getDocentePlanificacionPageData } from "@/features/docente/docente-service";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Planificación Académica MPPE · S.I.G.A. — E.T.C. "Andrés Bello"',
  description:
    'Elaboración y ponderación de planes de evaluación académica alineados con la normativa del MPPE para la Educación Media Técnica.',
};

export default async function DocentePlanificacionPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/docente/planificacion")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const { assignments, momentos } = await getDocentePlanificacionPageData(profile);

  return (
    <DocentePlanificacionView
      assignments={assignments}
      momentos={momentos}
    />
  );
}
