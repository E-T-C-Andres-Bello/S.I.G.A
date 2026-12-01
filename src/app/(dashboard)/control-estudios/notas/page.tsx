import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosNotasView } from "@/components/control-estudios/ControlEstudiosNotasView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getControlEstudiosNotasData } from "@/features/control-estudios/core-server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Motor MPPE y Materias Pendientes · Control de Estudios — S.I.G.A.',
};

export default async function ControlEstudiosNotasPage({
  searchParams,
}: {
  searchParams: Promise<{
    sectionId?: string;
    momentoId?: string;
    subjectId?: string;
  }>;
}) {
  const [profile, params] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);

  if (
    !canRoleAccessDashboardPath(profile.primaryRole, "/control-estudios/notas") ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const res = await getControlEstudiosNotasData(
    profile,
    params.sectionId ?? null,
    params.momentoId ?? null,
    params.subjectId ?? null
  );

  if (!res.ok) {
    return (
      <div className="siga-glass-surface mx-auto max-w-3xl rounded-[26px] border p-8 text-center text-sm text-muted-foreground">
        {res.message}
      </div>
    );
  }

  return <ControlEstudiosNotasView data={res.data} />;
}

