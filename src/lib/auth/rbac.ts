import type { DashboardUserProfile } from "./dashboard-session";
import {
  INSTITUTIONAL_ROLE_CODES,
  type InstitutionalRoleCode,
} from "./roles-catalog";

export type ExtendedActorRoleCode =
  | InstitutionalRoleCode
  | "tutor_empresarial_externo";

export const ALL_ADMIN_ROLES: readonly InstitutionalRoleCode[] = [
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
];

export const ANALYTIC_ROLES: readonly InstitutionalRoleCode[] = [
  "direccion",
  "subdirector_academico",
  "subdirector_tecnico",
  "control_estudios",
  "orientacion",
  "coordinador_pasantias",
  "coordinador_formacion_cientifica",
  "coordinador_formacion_general",
  "coordinador_mencion",
];

export const PEDAGOGICAL_SUPERVISION_ROLES: readonly InstitutionalRoleCode[] = [
  "direccion",
  "subdirector_academico",
  "subdirector_tecnico",
  "coordinador_formacion_cientifica",
  "coordinador_formacion_general",
  "coordinador_mencion",
];

export const PASANTIAS_READ_ROLES: readonly InstitutionalRoleCode[] = [
  "coordinador_pasantias",
  "subdirector_tecnico",
  "direccion",
  "subdirector_academico",
  "control_estudios",
  "coordinador_formacion_cientifica",
  "coordinador_mencion",
];

export const PASANTIAS_WRITE_ROLES: readonly InstitutionalRoleCode[] = [
  "coordinador_pasantias",
  "subdirector_tecnico",
  "direccion",
];

export const PEST_COORD_READ_ROLES: readonly InstitutionalRoleCode[] = [
  "direccion",
  "subdirector_academico",
  "subdirector_tecnico",
  "coordinador_formacion_cientifica",
  "coordinador_mencion",
  "control_estudios",
  "coordinador_pasantias",
  "coordinador_cultura",
];

export const PEST_COORD_WRITE_ROLES: readonly InstitutionalRoleCode[] = [
  "direccion",
  "subdirector_academico",
  "subdirector_tecnico",
  "coordinador_formacion_cientifica",
  "coordinador_mencion",
];

export const STAFF_ROLES: readonly InstitutionalRoleCode[] = [
  ...ALL_ADMIN_ROLES,
  "docente",
];

export interface ControlEstudiosRolePermissions {
  canViewOverview: boolean;
  canEditStructure: boolean;
  canEditEnrollments: boolean;
  canEditGrades: boolean;
  canReopenMomento: boolean;
  canEditSchedules: boolean;
  canManageTramites: boolean;
  canRevokeQr: boolean;
  componentScope:
    | "formacion_general"
    | "formacion_cientifica_tecnologica"
    | null;
}

export function getControlEstudiosPermissions(
  role: InstitutionalRoleCode
): ControlEstudiosRolePermissions {
  const isControlOrDir = role === "control_estudios" || role === "direccion";
  const isSubAcad = role === "subdirector_academico";

  return {
    canViewOverview: isControlOrDir || isSubAcad,
    canEditStructure: isControlOrDir,
    canEditEnrollments: isControlOrDir,
    canEditGrades: isControlOrDir || isSubAcad,
    canReopenMomento: isControlOrDir || isSubAcad,
    canEditSchedules: isControlOrDir,
    canManageTramites: isControlOrDir,
    canRevokeQr: isControlOrDir,
    componentScope:
      role === "coordinador_formacion_general"
        ? "formacion_general"
        : role === "coordinador_formacion_cientifica"
          ? "formacion_cientifica_tecnologica"
          : null,
  };
}

export function canWritePasantias(role: InstitutionalRoleCode): boolean {
  return PASANTIAS_WRITE_ROLES.includes(role);
}

export function canWritePestCoordination(role: InstitutionalRoleCode): boolean {
  return PEST_COORD_WRITE_ROLES.includes(role);
}

/**
 * Matriz canónica de Control de Acceso Basado en Roles (RBAC) por prefijo de ruta
 * dentro del monolito Next.js App Router de S.I.G.A.
 */
export const DASHBOARD_ROUTE_ACCESS: ReadonlyArray<{
  prefix: string;
  allowedRoles: readonly InstitutionalRoleCode[];
}> = [
  {
    prefix: "/control-estudios/orientacion",
    allowedRoles: ["orientacion", "direccion"],
  },
  {
    prefix: "/control-estudios/tramites",
    allowedRoles: ["control_estudios", "direccion", "subdirector_academico"],
  },
  {
    prefix: "/control-estudios/horarios",
    allowedRoles: [
      "control_estudios",
      "direccion",
      "subdirector_academico",
      "subdirector_tecnico",
      "coordinador_formacion_cientifica",
      "coordinador_formacion_general",
      "coordinador_mencion",
    ],
  },
  {
    prefix: "/control-estudios/gestion",
    allowedRoles: [
      "control_estudios",
      "direccion",
      "subdirector_academico",
      "subdirector_tecnico",
      "coordinador_formacion_cientifica",
      "coordinador_formacion_general",
    ],
  },
  {
    prefix: "/control-estudios",
    allowedRoles: ["control_estudios", "direccion", "subdirector_academico"],
  },
  {
    prefix: "/analitica/roles",
    allowedRoles: ["direccion", "subdirector_academico", "control_estudios"],
  },
  {
    prefix: "/analitica/mencion",
    allowedRoles: PEDAGOGICAL_SUPERVISION_ROLES,
  },
  {
    prefix: "/analitica",
    allowedRoles: ANALYTIC_ROLES,
  },
  {
    prefix: "/pasantias/tutor",
    allowedRoles: [
      "docente",
      "coordinador_pasantias",
      "subdirector_tecnico",
      "direccion",
    ],
  },
  {
    prefix: "/pasantias",
    allowedRoles: [
      ...PASANTIAS_READ_ROLES,
      "docente",
      "estudiante",
    ],
  },
  {
    prefix: "/proyectos/coordinacion",
    allowedRoles: PEST_COORD_READ_ROLES,
  },
  {
    prefix: "/proyectos",
    allowedRoles: [
      "estudiante",
      "docente",
      ...PEST_COORD_READ_ROLES,
    ],
  },
  {
    prefix: "/aula-virtual",
    allowedRoles: [
      "estudiante",
      "docente",
      "coordinador_mencion",
      "coordinador_formacion_cientifica",
      "coordinador_formacion_general",
      "subdirector_tecnico",
      "subdirector_academico",
      "direccion",
    ],
  },
  {
    prefix: "/docente",
    allowedRoles: ["docente", "subdirector_academico", "direccion"],
  },
  {
    prefix: "/cartelera/gestion",
    allowedRoles: ALL_ADMIN_ROLES,
  },
  {
    prefix: "/estudiante/cartelera",
    allowedRoles: INSTITUTIONAL_ROLE_CODES,
  },
  {
    prefix: "/estudiante",
    allowedRoles: ["estudiante", "direccion", "control_estudios"],
  },
  {
    prefix: "/notificaciones",
    allowedRoles: INSTITUTIONAL_ROLE_CODES,
  },
];

export function canRoleAccessDashboardPath(
  role: InstitutionalRoleCode,
  pathname: string
): boolean {
  const cleanPath = pathname.split("?")[0] || "/";
  for (const rule of DASHBOARD_ROUTE_ACCESS) {
    if (
      cleanPath === rule.prefix ||
      cleanPath.startsWith(`${rule.prefix}/`)
    ) {
      return rule.allowedRoles.includes(role);
    }
  }
  return false;
}

export function assertAuthorizedRole(
  profile: Pick<DashboardUserProfile, "primaryRole" | "accessTier">,
  allowedRoles: readonly InstitutionalRoleCode[],
  options?: { requireVerifiedWorkspace?: boolean }
): { ok: true } | { ok: false; message: string } {
  if (profile.accessTier === "suspended") {
    return {
      ok: false,
      message: "Tu cuenta institucional se encuentra temporalmente suspendida.",
    };
  }

  if (
    options?.requireVerifiedWorkspace &&
    profile.accessTier !== "verified_workspace"
  ) {
    return {
      ok: false,
      message:
        "Esta operación requiere vincular tu cuenta institucional @etcandresbello.org.",
    };
  }

  if (!allowedRoles.includes(profile.primaryRole)) {
    return {
      ok: false,
      message:
        "No cuentas con los permisos institucionales requeridos para realizar esta acción.",
    };
  }

  return { ok: true };
}
