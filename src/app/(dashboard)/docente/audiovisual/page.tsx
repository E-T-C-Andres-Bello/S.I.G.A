import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { DocenteAudiovisualView } from "@/features/docente/components/DocenteAudiovisualView";
import { getDocenteAudiovisualPageData } from "@/features/docente/docente-service";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Equipos Audiovisuales · S.I.G.A. — E.T.C. "Andrés Bello"',
  description:
    'Consulta de disponibilidad en tiempo real y reserva de equipos audiovisuales sin choques horarios.',
};

function getCaracasTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function DocenteAudiovisualPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/docente/audiovisual")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const { resources, reservations } = await getDocenteAudiovisualPageData(profile);
  const todayIso = getCaracasTodayIso();

  return (
    <DocenteAudiovisualView
      initialResources={resources}
      initialReservations={reservations}
      todayIso={todayIso}
    />
  );
}
