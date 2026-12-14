export const INSTITUTIONAL_ROLE_CODES = [
  "direccion",
  "subdirector_academico",
  "subdirector_tecnico",
  "control_estudios",
  "orientacion",
  "coordinador_pasantias",
  "coordinador_formacion_cientifica",
  "coordinador_formacion_general",
  "coordinador_mencion",
  "coordinador_cultura",
  "docente",
  "estudiante",
] as const;

export type InstitutionalRoleCode = (typeof INSTITUTIONAL_ROLE_CODES)[number];

export interface ActiveRoleAssignment {
  code: InstitutionalRoleCode;
  name: string;
  hierarchyLevel: number;
  mencionId: string | null;
  mencionName: string | null;
}

export const ROLE_HOME_ROUTES: Record<InstitutionalRoleCode, string> = {
  direccion: "/analitica",
  subdirector_academico: "/analitica",
  subdirector_tecnico: "/analitica/mencion",
  control_estudios: "/control-estudios",
  orientacion: "/control-estudios/orientacion",
  coordinador_pasantias: "/pasantias",
  coordinador_formacion_cientifica: "/analitica/mencion",
  coordinador_formacion_general: "/analitica/mencion",
  coordinador_mencion: "/analitica/mencion",
  coordinador_cultura: "/cartelera/gestion",
  docente: "/docente",
  estudiante: "/estudiante",
};

/**
 * Resuelve de forma fail-closed el rol activo de vista:
 * si la cookie coincide con un rol vigente asignado al usuario, lo usa;
 * en caso contrario revierte estrictamente al rol de mayor jerarquía.
 */
export function resolveEffectiveActiveRole(
  activeRoles: ActiveRoleAssignment[],
  highestRole: InstitutionalRoleCode,
  cookieRole: string | null
): {
  effectiveRole: InstitutionalRoleCode;
  mencionId: string | null;
} {
  if (cookieRole) {
    const matched = activeRoles.find((r) => r.code === cookieRole);
    if (matched) {
      return {
        effectiveRole: matched.code,
        mencionId: matched.mencionId,
      };
    }
  }

  const highestAssignment = activeRoles.find((r) => r.code === highestRole);
  return {
    effectiveRole: highestRole,
    mencionId: highestAssignment?.mencionId ?? null,
  };
}
