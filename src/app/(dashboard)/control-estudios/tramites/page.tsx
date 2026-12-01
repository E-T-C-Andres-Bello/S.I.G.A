import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosTramitesView } from "@/components/control-estudios/ControlEstudiosTramitesView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getControlEstudiosTramitesData } from "@/features/control-estudios/tramites-admin-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Trámites y Constancias · Control de Estudios · S.I.G.A.',
};

interface ControlEstudiosTramitesPageProps {
  searchParams: Promise<{
    tab?: string;
    solicitud?: string;
  }>;
}

export default async function ControlEstudiosTramitesPage({
  searchParams,
}: ControlEstudiosTramitesPageProps) {
  const [profile, params] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);

  if (
    !canRoleAccessDashboardPath(
      profile.primaryRole,
      "/control-estudios/tramites"
    ) ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const initialData = await getControlEstudiosTramitesData(profile);
  const initialTab =
    params.tab === "documentos"
      ? "documentos"
      : params.tab === "aranceles"
        ? "aranceles"
        : "cola";

  return (
    <ControlEstudiosTramitesView
      initialData={initialData}
      initialTab={initialTab}
      initialRequestId={params.solicitud ?? null}
    />
  );
}
