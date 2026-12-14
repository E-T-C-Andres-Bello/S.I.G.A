import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { StudentStudyZoneView } from "@/components/estudiante/estudio/StudentStudyZoneView";
import { getStudentStudyZoneData } from "@/features/estudio/study-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

export const metadata: Metadata = {
  title: 'Zona de Estudio Offline · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function EstudianteEstudioPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (profile.primaryRole !== "estudiante") {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/estudiante");
  }

  const initialData = await getStudentStudyZoneData(profile);

  return (
    <StudentStudyZoneView
      userId={profile.internalUserId}
      initialData={initialData}
    />
  );
}
