import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosUnifiedView } from "@/components/control-estudios/ControlEstudiosUnifiedView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import {
  getControlEstudiosEstructuraData,
  getControlEstudiosInscripcionesData,
  getControlEstudiosNotasData,
} from "@/features/control-estudios/core-server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Control de Estudios y Secretaría · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function ControlEstudiosGestionPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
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
    !canRoleAccessDashboardPath(
      profile.primaryRole,
      "/control-estudios/gestion"
    ) ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  const [estRes, insRes, notRes] = await Promise.all([
    getControlEstudiosEstructuraData(profile),
    getControlEstudiosInscripcionesData(profile),
    getControlEstudiosNotasData(
      profile,
      params.sectionId ?? null,
      params.momentoId ?? null,
      params.subjectId ?? null
    ),
  ]);

  if (!estRes.ok || !insRes.ok || !notRes.ok) {
    return (
      <div className="siga-glass-surface mx-auto max-w-3xl rounded-[26px] border p-8 text-center text-sm text-muted-foreground">
        {!estRes.ok
          ? estRes.message
          : !insRes.ok
            ? insRes.message
            : !notRes.ok
              ? notRes.message
              : "No fue posible cargar Control de Estudios."}
      </div>
    );
  }

  const initialSection =
    params.tab === "inscripciones" || params.tab === "notas"
      ? params.tab
      : "estructura";

  return (
    <ControlEstudiosUnifiedView
      estructura={estRes.data}
      inscripciones={insRes.data}
      notas={notRes.data}
      initialSection={initialSection}
    />
  );
}

