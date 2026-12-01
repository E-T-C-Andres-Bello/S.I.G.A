import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { RoleGenericDashboardView } from "@/components/dashboard/RoleGenericDashboardView";
import { StudentInternshipPortalView } from "@/components/pasantias/StudentInternshipPortalView";
import { getStudentInternshipPortalData } from "@/features/pasantias/student-internship-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Portal de Pasantías · S.I.G.A. — E.T.C. "Andrés Bello"',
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

export default async function PasantiasHomePage() {
  const profile = await getAuthenticatedDashboardContext();
  if (!canRoleAccessDashboardPath(profile.primaryRole, "/pasantias")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.primaryRole === "estudiante") {
    if (profile.accessTier !== "verified_workspace") {
      redirect("/estudiante");
    }

    const portalData = await getStudentInternshipPortalData(profile);
    if (portalData.accessMode === "blocked") {
      redirect("/estudiante");
    }

    return <StudentInternshipPortalView data={portalData} />;
  }

  if (
    profile.primaryRole === "docente" ||
    profile.primaryRole === "coordinador_mencion"
  ) {
    redirect("/pasantias/tutor");
  }

  const { todayIso, greeting } = getCaracasTimeContext();

  return (
    <RoleGenericDashboardView
      profile={profile}
      workspaceKey="pasantias"
      todayIso={todayIso}
      greeting={greeting}
    />
  );
}
