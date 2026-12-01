import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosOverviewView } from "@/components/control-estudios/ControlEstudiosOverviewView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getControlEstudiosOverviewData } from "@/features/control-estudios/tramites-admin-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Control de Estudios · S.I.G.A. — E.T.C. "Andrés Bello"',
};

function getCaracasGreeting(): string {
  const hourFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Caracas",
    hour: "numeric",
    hour12: false,
  });
  const hour = Number(hourFormatter.format(new Date()));
  return hour < 12
    ? "Buenos días"
    : hour < 19
      ? "Buenas tardes"
      : "Buenas noches";
}

export default async function ControlEstudiosHomePage() {
  const profile = await getAuthenticatedDashboardContext();

  if (
    !canRoleAccessDashboardPath(profile.primaryRole, "/control-estudios") ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const data = await getControlEstudiosOverviewData(profile);

  return (
    <ControlEstudiosOverviewView
      profile={profile}
      data={data}
      greeting={getCaracasGreeting()}
    />
  );
}
