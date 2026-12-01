import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { StudentPortfolioStudioView } from "@/components/portafolio/StudentPortfolioStudioView";
import { getStudentPortfolioWorkspaceData } from "@/features/portafolio/portfolio-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Portafolio Técnico y CV · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function EstudiantePortafolioPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/estudiante/portafolio")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/estudiante");
  }

  const initialData = await getStudentPortfolioWorkspaceData(profile);
  return (
    <StudentPortfolioStudioView
      initialData={initialData}
      userScopeId={profile.internalUserId}
    />
  );
}
