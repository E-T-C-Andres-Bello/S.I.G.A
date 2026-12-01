import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RolesAuditoriaView } from "@/components/analitica/RolesAuditoriaView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getRolesAndAuditData } from "@/features/analitica/roles-server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Roles y Auditoría · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function RolesAuditoriaPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (
    !canRoleAccessDashboardPath(profile.primaryRole, "/analitica/roles") ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const res = await getRolesAndAuditData(profile);
  if (!res.ok) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-border/60 bg-card p-8 text-center text-sm text-muted-foreground">
        {res.message}
      </div>
    );
  }

  return <RolesAuditoriaView data={res.data} />;
}

