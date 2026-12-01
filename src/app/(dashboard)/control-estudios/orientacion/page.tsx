import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { OrientacionDashboardView } from "@/components/orientacion/OrientacionDashboardView";
import { getOrientacionDashboardData } from "@/features/orientacion/server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Orientación y Bienestar · S.I.G.A. — E.T.C. "Andrés Bello"',
};

function getCaracasTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function OrientacionHomePage() {
  const profile = await getAuthenticatedDashboardContext();
  if (
    !canRoleAccessDashboardPath(
      profile.primaryRole,
      "/control-estudios/orientacion"
    ) ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const res = await getOrientacionDashboardData(profile);
  if (!res.ok) {
    return (
      <div className="siga-glass-surface mx-auto max-w-3xl rounded-[26px] border p-8 text-center text-sm text-muted-foreground">
        {res.message}
      </div>
    );
  }

  return (
    <OrientacionDashboardView
      data={res.data}
      todayIso={getCaracasTodayIso()}
    />
  );
}
