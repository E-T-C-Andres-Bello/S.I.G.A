import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { DocenteDashboardHomeView } from "@/features/docente/components/DocenteDashboardHomeView";
import { getDocenteHomePageData } from "@/features/docente/docente-service";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Inicio Docente · S.I.G.A. — E.T.C. "Andrés Bello"',
};

function getCaracasTimeContext(): { todayIso: string; greeting: string } {
  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const hourFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Caracas",
    hour: "numeric",
    hour12: false,
  });

  const hour = Number(hourFormatter.format(now));
  const greeting =
    hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  return {
    todayIso: dateFormatter.format(now),
    greeting,
  };
}

export default async function DocenteHomePage() {
  const profile = await getAuthenticatedDashboardContext();
  if (!canRoleAccessDashboardPath(profile.primaryRole, "/docente")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const [{ todayIso, greeting }, data] = await Promise.all([
    Promise.resolve(getCaracasTimeContext()),
    getDocenteHomePageData(profile),
  ]);

  return (
    <DocenteDashboardHomeView
      profile={profile}
      data={data}
      todayIso={todayIso}
      greeting={greeting}
    />
  );
}
