import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { TeacherInternshipTutorView } from "@/components/pasantias/TeacherInternshipTutorView";
import { getTeacherInternshipTutorData } from "@/features/pasantias/tutor-internship-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

export const metadata: Metadata = {
  title: 'Tutoría de Pasantías · S.I.G.A. — E.T.C. "Andrés Bello"',
};

const ALLOWED_ROLES = new Set([
  "docente",
  "coordinador_mencion",
  "coordinador_pasantias",
  "direccion",
]);

export default async function TeacherInternshipTutorPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (
    !ALLOWED_ROLES.has(profile.primaryRole) ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const data = await getTeacherInternshipTutorData(profile);
  return <TeacherInternshipTutorView data={data} />;
}
