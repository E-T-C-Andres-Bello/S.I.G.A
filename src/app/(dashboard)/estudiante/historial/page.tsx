import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import {
  StudentAcademicHistoryView,
  type StudentHistorialTab,
} from "@/components/estudiante/StudentAcademicHistoryView";
import { getStudentAcademicHistoryPageData } from "@/features/estudiante/academic-history-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

export const metadata: Metadata = {
  title: 'Resumen Académico · S.I.G.A. — E.T.C. "Andrés Bello"',
};

interface EstudianteHistorialPageProps {
  searchParams: Promise<{
    tab?: string;
  }>;
}

const VALID_TABS = new Set<StudentHistorialTab>([
  "pensum",
  "historial",
  "boletines",
]);

export default async function EstudianteHistorialPage({
  searchParams,
}: EstudianteHistorialPageProps) {
  const [profile, params] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);

  if (profile.primaryRole !== "estudiante") {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/estudiante");
  }

  const data = await getStudentAcademicHistoryPageData(profile);
  const initialTab: StudentHistorialTab =
    params.tab && VALID_TABS.has(params.tab as StudentHistorialTab)
      ? (params.tab as StudentHistorialTab)
      : "pensum";

  return <StudentAcademicHistoryView data={data} initialTab={initialTab} />;
}
