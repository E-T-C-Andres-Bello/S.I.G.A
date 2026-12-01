import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosEstructuraView } from "@/components/control-estudios/ControlEstudiosEstructuraView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getControlEstudiosEstructuraData } from "@/features/control-estudios/core-server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Estructura Académica · Control de Estudios — S.I.G.A.',
};

export default async function ControlEstudiosEstructuraPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (
    !canRoleAccessDashboardPath(
      profile.primaryRole,
      "/control-estudios/estructura"
    ) ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const res = await getControlEstudiosEstructuraData(profile);
  if (!res.ok) {
    return (
      <div className="siga-glass-surface mx-auto max-w-3xl rounded-[26px] border p-8 text-center text-sm text-muted-foreground">
        {res.message}
      </div>
    );
  }

  return <ControlEstudiosEstructuraView data={res.data} />;
}

