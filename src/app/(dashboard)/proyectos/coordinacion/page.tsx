import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { AppCard, AppCardTitle } from "@/components/dashboard/AppPrimitives";
import { PestCoordinationView } from "@/components/proyectos/PestCoordinationView";
import { getCoordinationPestWorkspace } from "@/features/proyectos/projects-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Proyectos PEST y Feria · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function ProyectosCoordinacionPage({
  searchParams,
}: {
  searchParams: Promise<{ mencionId?: string }>;
}) {
  const [profile, resolvedParams] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);

  if (
    !canRoleAccessDashboardPath(profile.primaryRole, "/proyectos/coordinacion")
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (profile.accessTier !== "verified_workspace") {
    redirect("/");
  }

  const res = await getCoordinationPestWorkspace(
    profile,
    resolvedParams.mencionId ?? null
  );

  if (!res.ok) {
    return (
      <AppCard className="mx-auto max-w-2xl p-8 text-center">
        <AppCardTitle>No se pudo cargar la coordinación PEST</AppCardTitle>
        <p className="mt-2 text-sm text-muted-foreground">{res.message}</p>
      </AppCard>
    );
  }

  return <PestCoordinationView initialData={res.data} />;
}
