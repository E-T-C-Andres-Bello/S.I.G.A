import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosHorariosView } from "@/components/control-estudios/ControlEstudiosHorariosView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getControlEstudiosHorariosData } from "@/features/control-estudios/horarios-server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import {
  canRoleAccessDashboardPath,
  getControlEstudiosPermissions,
} from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Creador de Horarios · Control de Estudios — S.I.G.A.',
};

export default async function ControlEstudiosHorariosPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (
    !canRoleAccessDashboardPath(
      profile.primaryRole,
      "/control-estudios/horarios"
    ) ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const res = await getControlEstudiosHorariosData(profile);
  if (!res.ok) {
    return (
      <div className="mx-auto max-w-3xl rounded-[20px] bg-card p-8 text-center text-sm text-muted-foreground shadow-[var(--fy-shadow)]">
        {res.message}
      </div>
    );
  }

  const perms = getControlEstudiosPermissions(profile.primaryRole);
  return (
    <ControlEstudiosHorariosView
      data={res.data}
      readOnly={!perms.canEditSchedules}
    />
  );
}
