import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BulletinEditorialStudioView } from "@/components/cartelera/BulletinEditorialStudioView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getSchoolBulletinData } from "@/features/cartelera/announcements-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Gestionar Cartelera · S.I.G.A. — E.T.C. "Andrés Bello"',
};

interface CarteleraGestionPageProps {
  searchParams: Promise<{ edit?: string }>;
}

export default async function CarteleraGestionPage({
  searchParams,
}: CarteleraGestionPageProps) {
  const [profile, params] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/cartelera/gestion")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante/cartelera");
  }

  const initialData = await getSchoolBulletinData(profile, {
    includeEditorial: true,
    limit: 80,
  });

  if (!initialData.canPublish) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante/cartelera");
  }

  return (
    <BulletinEditorialStudioView
      profile={profile}
      initialData={initialData}
      initialEditId={params.edit ?? null}
    />
  );
}
