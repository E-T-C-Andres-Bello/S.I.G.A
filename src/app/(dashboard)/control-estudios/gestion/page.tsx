import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ControlEstudiosUnifiedView } from "@/components/control-estudios/ControlEstudiosUnifiedView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import {
  getControlEstudiosEstructuraData,
  getControlEstudiosInscripcionesData,
  getControlEstudiosNotasData,
} from "@/features/control-estudios/core-server";
import { getControlEstudiosHorariosData } from "@/features/control-estudios/horarios-server";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import {
  canRoleAccessDashboardPath,
  getControlEstudiosPermissions,
} from "@/lib/auth/rbac";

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

  const perms = getControlEstudiosPermissions(profile.primaryRole);
  const canReadEstructura = !perms.componentScope;
  const canReadInscripciones =
    profile.primaryRole === "control_estudios" ||
    profile.primaryRole === "direccion" ||
    profile.primaryRole === "subdirector_academico";

  const [estRes, insRes, notRes, horRes] = await Promise.all([
    canReadEstructura
      ? getControlEstudiosEstructuraData(profile)
      : Promise.resolve(null),
    canReadInscripciones
      ? getControlEstudiosInscripcionesData(profile)
      : Promise.resolve(null),
    getControlEstudiosNotasData(
      profile,
      params.sectionId ?? null,
      params.momentoId ?? null,
      params.subjectId ?? null
    ),
    getControlEstudiosHorariosData(profile),
  ]);

  if (
    (estRes && !estRes.ok) ||
    (insRes && !insRes.ok) ||
    !notRes.ok ||
    !horRes.ok
  ) {
    return (
      <div className="siga-surface mx-auto max-w-3xl rounded-[26px] border p-8 text-center text-sm text-muted-foreground">
        {estRes && !estRes.ok
          ? estRes.message
          : insRes && !insRes.ok
            ? insRes.message
            : !notRes.ok
              ? notRes.message
              : !horRes.ok
                ? horRes.message
                : "No fue posible cargar Control de Estudios."}
      </div>
    );
  }

  const allowedTabs: Array<"estructura" | "inscripciones" | "notas" | "horarios"> = [
    ...(canReadEstructura ? (["estructura"] as const) : []),
    ...(canReadInscripciones ? (["inscripciones"] as const) : []),
    "notas",
    "horarios",
  ];
  const requestedTab =
    params.tab === "estructura" ||
    params.tab === "inscripciones" ||
    params.tab === "notas" ||
    params.tab === "horarios"
      ? params.tab
      : allowedTabs[0];
  const initialSection = allowedTabs.includes(requestedTab)
    ? requestedTab
    : allowedTabs[0];

  return (
    <ControlEstudiosUnifiedView
      estructura={estRes?.data ?? null}
      inscripciones={insRes?.data ?? null}
      notas={notRes.data}
      horarios={horRes.data}
      initialSection={initialSection}
      permissions={perms}
    />
  );
}

