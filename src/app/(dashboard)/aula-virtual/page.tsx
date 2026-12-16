import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { AulaVirtualCampusView } from "@/components/aula-virtual/AulaVirtualCampusView";
import type { MoodleWorkspaceSection } from "@/components/aula-virtual/AulaVirtualParticleHero";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import { getAulaVirtualCampusData } from "@/features/aula-virtual/aula-virtual-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export const metadata: Metadata = {
  title: 'Aula Virtual · S.I.G.A. — E.T.C. "Andrés Bello"',
};

interface AulaVirtualPageProps {
  searchParams: Promise<{
    seccion?: string;
  }>;
}

export default async function AulaVirtualPage({
  searchParams,
}: AulaVirtualPageProps) {
  const [profile, params] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/aula-virtual")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (
    profile.primaryRole === "estudiante" &&
    profile.accessTier !== "verified_workspace"
  ) {
    return (
      <div className="siga-app-shell flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
        <div className="w-full max-w-lg rounded-[26px] bg-muted p-5 sm:p-7">
          <div className="space-y-4 rounded-[20px] bg-card p-6 text-center shadow-[var(--fy-shadow)]">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]">
              <ShieldAlert className="size-6" aria-hidden="true" />
            </span>
            <h1 className="text-xl font-semibold tracking-[-0.025em] text-foreground">
              Activa tu correo institucional para ingresar al Aula Virtual
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Actualmente estás navegando con acceso provisional por cédula.
              Vincula tu cuenta institucional de Google Workspace para acceder a
              tus cursos, entregas, foros y evaluaciones en línea.
            </p>
            <div className="pt-2">
              <Link
                href="/estudiante"
                className="siga-primary siga-focus inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>Volver al Portal Estudiantil</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const campusData = await getAulaVirtualCampusData(profile);
  const initialSection: MoodleWorkspaceSection =
    params.seccion === "labs" || params.seccion === "laboratorios"
      ? "labs"
      : params.seccion === "tutor"
        ? "tutor"
        : "courses";

  return (
    <AulaVirtualCampusView
      profile={profile}
      data={campusData}
      initialSection={initialSection}
    />
  );
}
