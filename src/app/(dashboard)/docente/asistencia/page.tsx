import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";
import { DocenteAsistenciaView } from "@/features/docente/components/DocenteAsistenciaView";
import { getDocenteAsistenciaPageData } from "@/features/docente/docente-service";

export const metadata: Metadata = {
  title: 'Control de Asistencia y Diario · S.I.G.A. — E.T.C. "Andrés Bello"',
  description:
    'Pase de lista diario, diario pedagógico de clases y notificación formal de inasistencias docentes.',
};

function getCaracasTodayIso(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

export default async function DocenteAsistenciaPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/docente/asistencia")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const {
    assignments,
    momentos,
    initialMomentoId,
    initialStudents,
    initialDiary,
    initialAbsences,
  } = await getDocenteAsistenciaPageData(profile);

  const todayIso = getCaracasTodayIso();

  return (
    <DocenteAsistenciaView
      assignments={assignments}
      momentos={momentos}
      initialMomentoId={initialMomentoId}
      initialStudents={initialStudents}
      initialDiary={initialDiary}
      initialAbsences={initialAbsences}
      todayIso={todayIso}
    />
  );
}
