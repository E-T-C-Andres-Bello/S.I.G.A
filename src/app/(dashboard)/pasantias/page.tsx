import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { PasantiasCoordinacionView } from "@/components/pasantias/PasantiasCoordinacionView";
import { StudentInternshipPortalView } from "@/components/pasantias/StudentInternshipPortalView";
import { getPasantiasCoordinacionData } from "@/features/pasantias/coordinacion-server";
import { getStudentInternshipPortalData } from "@/features/pasantias/student-internship-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import {
  canRoleAccessDashboardPath,
  canWritePasantias,
} from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Portal de Pasantías · S.I.G.A. — E.T.C. "Andrés Bello"',
};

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

  if (profile.primaryRole === "docente") {
    redirect("/pasantias/tutor");
  }

  const res = await getPasantiasCoordinacionData(profile);
  if (!res.ok) {
    return (
      <div className="siga-glass-surface mx-auto max-w-3xl rounded-[26px] border p-8 text-center text-sm text-muted-foreground">
        {res.message}
      </div>
    );
  }

  return (
    <PasantiasCoordinacionView
      data={res.data}
      readOnly={!canWritePasantias(profile.primaryRole)}
    />
  );
}
