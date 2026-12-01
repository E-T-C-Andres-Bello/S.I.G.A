import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { StudentAttendanceHubView } from "@/components/estudiante/StudentAttendanceHubView";
import { getStudentAttendanceOverviewData } from "@/features/estudiante/attendance-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Mi Día Escolar y Asistencia · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function EstudianteAsistenciaPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (profile.primaryRole !== "estudiante") {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/estudiante");
  }

  const data = await getStudentAttendanceOverviewData(profile);

  return <StudentAttendanceHubView data={data} />;
}
