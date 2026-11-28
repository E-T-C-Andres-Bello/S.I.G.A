import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { RoleGenericDashboardView } from "@/components/dashboard/RoleGenericDashboardView";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Orientación y Bienestar · S.I.G.A. — E.T.C. "Andrés Bello"',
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

export default async function OrientacionHomePage() {
  const profile = await getAuthenticatedDashboardContext();
  if (
    !canRoleAccessDashboardPath(
      profile.primaryRole,
      "/control-estudios/orientacion"
    )
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }
  const { todayIso, greeting } = getCaracasTimeContext();

  return (
    <RoleGenericDashboardView
      profile={profile}
      workspaceKey="orientacion"
      todayIso={todayIso}
      greeting={greeting}
    />
  );
}
