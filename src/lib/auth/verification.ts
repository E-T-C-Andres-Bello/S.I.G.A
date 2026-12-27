import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withServiceDb,
} from "@/lib/db/neon";
import { devError, devWarn, maskEmailForDevLog } from "@/lib/dev-logger";
import {
  isInstitutionalEmail,
  sanitizeInternalNextPath,
  type AuthErrorCode,
} from "@/lib/validators/auth";

import { canRoleAccessDashboardPath } from "./rbac";
import {
  INSTITUTIONAL_ROLE_CODES,
  ROLE_HOME_ROUTES,
  type ActiveRoleAssignment,
  type InstitutionalRoleCode,
} from "./roles-catalog";

export {
  INSTITUTIONAL_ROLE_CODES,
  ROLE_HOME_ROUTES,
  type ActiveRoleAssignment,
  type InstitutionalRoleCode,
};

interface InternalUserRow {
  id: string;
  auth_user_id: string | null;
  institutional_email: string | null;
  access_tier: "provisional_cedula" | "verified_workspace" | "suspended";
  is_active: boolean;
  deleted_at: string | null;
}

interface RoleQueryRow {
  code: string;
  name: string;
  hierarchy_level: number;
  requires_workspace: boolean;
  mencion_id: string | null;
  mencion_name: string | null;
}

export type PreEnrollmentCheckResult =
  | {
      ok: true;
      internalUserId: string;
      primaryRole: InstitutionalRoleCode;
      activeRoles: ActiveRoleAssignment[];
      redirectTo: string;
    }
  | {
      ok: false;
      errorCode: AuthErrorCode;
    };

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const pgErr = error as { code?: string; message?: string };
  return (
    pgErr.code === "42P01" ||
    Boolean(pgErr.message?.includes("does not exist"))
  );
}

const PROVISIONAL_ALLOWED_EXACT = new Set(["/estudiante"]);
const PROVISIONAL_ALLOWED_PREFIXES = [
  "/estudiante/perfil",
  "/estudiante/cartelera",
];

/**
 * Resuelve de forma segura el destino post-login validando saneamiento, ausencia
 * de bucles (`/`, `/login`, `/api/*`), restricciones `provisional_cedula` y RBAC.
 */
export function resolveSafePostLoginRedirect(params: {
  requestedNextPath?: string | null;
  primaryRole: InstitutionalRoleCode;
  accessTier: "provisional_cedula" | "verified_workspace" | "suspended";
}): string {
  const fallback = ROLE_HOME_ROUTES[params.primaryRole];
  const safeNext = sanitizeInternalNextPath(params.requestedNextPath);
  if (!safeNext) return fallback;

  const pathname = new URL(safeNext, "https://internal.invalid").pathname;
  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/api/")
  ) {
    return fallback;
  }

  if (params.accessTier === "provisional_cedula") {
    const allowedProvisional =
      PROVISIONAL_ALLOWED_EXACT.has(pathname) ||
      PROVISIONAL_ALLOWED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
      );
    return allowedProvisional ? safeNext : fallback;
  }

  if (!canRoleAccessDashboardPath(params.primaryRole, pathname)) {
    return fallback;
  }

  return safeNext;
}

/**
 * Resuelve la cuenta de autenticación (por cédula canónica sin exponer existencia en cliente)
 * consultando exclusivamente `public.users` y `public.auth_user` en Neon desde servidor.
 */
export async function resolveAuthEmailForCedula(
  canonicalCedula: string
): Promise<{ ok: true; email: string } | { ok: false; errorCode: AuthErrorCode }> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, errorCode: "auth_not_configured" };
  }

  try {
    return await withServiceDb(async (client) => {
      const userRow = await querySingleRow<{
        auth_user_id: string | null;
        institutional_email: string | null;
        is_active: boolean;
        access_tier: "provisional_cedula" | "verified_workspace" | "suspended";
        auth_email: string | null;
      }>(
        client,
        `SELECT u.auth_user_id,
                u.institutional_email,
                u.is_active,
                u.access_tier,
                au.email AS auth_email
           FROM public.users u
           LEFT JOIN public.auth_user au ON au.id = u.auth_user_id::text
          WHERE u.cedula = $1
            AND u.deleted_at IS NULL
          LIMIT 1`,
        [canonicalCedula]
      );

      if (!userRow || !userRow.auth_user_id) {
        return { ok: false, errorCode: "not_enrolled" };
      }

      if (!userRow.is_active || userRow.access_tier === "suspended") {
        return { ok: false, errorCode: "account_suspended" };
      }

      if (userRow.auth_email) {
        return { ok: true, email: userRow.auth_email.toLowerCase() };
      }

      if (
        userRow.institutional_email &&
        isInstitutionalEmail(userRow.institutional_email)
      ) {
        return { ok: true, email: userRow.institutional_email.toLowerCase() };
      }

      return { ok: false, errorCode: "not_enrolled" };
    });
  } catch (error) {
    devError("auth:verification", "Error SQL al resolver cédula", error);
    return {
      ok: false,
      errorCode: isMissingTableError(error) ? "schema_not_ready" : "not_enrolled",
    };
  }
}

/**
 * Verifica de forma estricta (fail-closed) sobre Neon PostgreSQL que:
 * 1) El dominio institucional `@etcandresbello.org` sea válido cuando el flujo lo exige.
 * 2) El usuario exista pre-inscrito en `public.users` (`deleted_at IS NULL`).
 * 3) Posea al menos un rol activo en `user_roles` conectado con `roles`.
 */
export async function verifyPreEnrolledAccess(params: {
  authUserId: string;
  email: string | null | undefined;
  loginMethod: "google_oauth" | "credentials";
  requestedNextPath?: string | null;
}): Promise<PreEnrollmentCheckResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, errorCode: "auth_not_configured" };
  }

  const normalizedEmail = params.email?.trim().toLowerCase() ?? "";

  if (params.loginMethod === "google_oauth" && !isInstitutionalEmail(normalizedEmail)) {
    return { ok: false, errorCode: "domain_not_allowed" };
  }

  try {
    return await withServiceDb(async (client) => {
      let matchedUser = await querySingleRow<InternalUserRow>(
        client,
        `SELECT id, auth_user_id, institutional_email, access_tier, is_active, deleted_at
           FROM public.users
          WHERE auth_user_id = $1::uuid
            AND deleted_at IS NULL
          LIMIT 1`,
        [params.authUserId]
      );

      // Elevación automática si el alumno provisional vincula su Google Workspace (@etcandresbello.org)
      if (
        matchedUser &&
        matchedUser.access_tier === "provisional_cedula" &&
        params.loginMethod === "google_oauth" &&
        isInstitutionalEmail(normalizedEmail)
      ) {
        if (
          matchedUser.institutional_email &&
          matchedUser.institutional_email.toLowerCase() !== normalizedEmail
        ) {
          return { ok: false, errorCode: "domain_not_allowed" };
        }

        const emailOwner = await querySingleRow<{ id: string }>(
          client,
          `SELECT id
             FROM public.users
            WHERE lower(institutional_email) = $1
              AND id <> $2::uuid
              AND deleted_at IS NULL
            LIMIT 1`,
          [normalizedEmail, matchedUser.id]
        );

        if (emailOwner) {
          return { ok: false, errorCode: "domain_not_allowed" };
        }

        const upgradedUser = await querySingleRow<InternalUserRow>(
          client,
          `UPDATE public.users
              SET institutional_email = $1,
                  access_tier = 'verified_workspace',
                  workspace_verified_at = now()
            WHERE id = $2::uuid
              AND access_tier = 'provisional_cedula'
            RETURNING id, auth_user_id, institutional_email, access_tier, is_active, deleted_at`,
          [normalizedEmail, matchedUser.id]
        );

        if (!upgradedUser) {
          return { ok: false, errorCode: "oauth_failed" };
        }

        matchedUser = upgradedUser;
      }

      // Primer ingreso Workspace (exclusivo Google OAuth) de un usuario pre-inscrito por correo institucional
      if (
        !matchedUser &&
        params.loginMethod === "google_oauth" &&
        isInstitutionalEmail(normalizedEmail)
      ) {
        const byInstitutionalEmail = await querySingleRow<InternalUserRow>(
          client,
          `SELECT id, auth_user_id, institutional_email, access_tier, is_active, deleted_at
             FROM public.users
            WHERE lower(institutional_email) = $1
              AND deleted_at IS NULL
            LIMIT 1`,
          [normalizedEmail]
        );

        if (
          byInstitutionalEmail &&
          (byInstitutionalEmail.auth_user_id === null ||
            byInstitutionalEmail.access_tier === "provisional_cedula")
        ) {
          const boundUser = await querySingleRow<InternalUserRow>(
            client,
            `UPDATE public.users
                SET auth_user_id = $1::uuid,
                    access_tier = 'verified_workspace',
                    workspace_verified_at = now()
              WHERE id = $2::uuid
              RETURNING id, auth_user_id, institutional_email, access_tier, is_active, deleted_at`,
            [params.authUserId, byInstitutionalEmail.id]
          );

          if (boundUser) {
            matchedUser = boundUser;
          }
        }
      }

      if (!matchedUser) {
        devWarn("auth:verification", "Usuario no encontrado o eliminado en public.users", {
          account: maskEmailForDevLog(normalizedEmail),
        });
        return { ok: false, errorCode: "not_enrolled" };
      }

      if (!matchedUser.is_active || matchedUser.access_tier === "suspended") {
        devWarn("auth:verification", "Cuenta inactiva o suspendida", {
          account: maskEmailForDevLog(normalizedEmail),
          accessTier: matchedUser.access_tier,
        });
        return { ok: false, errorCode: "account_suspended" };
      }

      if (
        matchedUser.access_tier !== "provisional_cedula" &&
        !isInstitutionalEmail(normalizedEmail)
      ) {
        devWarn("auth:verification", "Correo fuera de dominio institucional para cuenta verificada", {
          account: maskEmailForDevLog(normalizedEmail),
        });
        return { ok: false, errorCode: "domain_not_allowed" };
      }

      const rolesResult = await client.query<RoleQueryRow>(
        `SELECT r.code,
                r.name,
                r.hierarchy_level,
                r.requires_workspace,
                ur.mencion_id,
                m.name AS mencion_name
           FROM public.user_roles ur
           JOIN public.roles r ON r.id = ur.role_id
           LEFT JOIN public.menciones m ON m.id = ur.mencion_id
          WHERE ur.user_id = $1::uuid
            AND ur.is_active = true
            AND r.is_active = true
            AND ur.valid_from <= CURRENT_DATE
            AND (ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)
          ORDER BY r.hierarchy_level DESC, ur.created_at DESC`,
        [matchedUser.id]
      );

      const resolvedRoles = rolesResult.rows.filter(
        (role): role is RoleQueryRow & { code: InstitutionalRoleCode } =>
          role.code in ROLE_HOME_ROUTES
      );

      const primaryRole = resolvedRoles[0];
      if (!primaryRole) {
        devWarn("auth:verification", "Usuario sin rol activo en public.user_roles", {
          account: maskEmailForDevLog(normalizedEmail),
        });
        return { ok: false, errorCode: "role_missing" };
      }

      if (
        matchedUser.access_tier === "provisional_cedula" &&
        resolvedRoles.some((role) => role.requires_workspace)
      ) {
        devWarn("auth:verification", "Rol requiere Google Workspace pero la cuenta es provisional_cedula", {
          account: maskEmailForDevLog(normalizedEmail),
          primaryRole: primaryRole.code,
        });
        return { ok: false, errorCode: "domain_not_allowed" };
      }

      const seenCodes = new Set<InstitutionalRoleCode>();
      const activeRoles: ActiveRoleAssignment[] = [];
      for (const r of resolvedRoles) {
        if (seenCodes.has(r.code)) continue;
        seenCodes.add(r.code);
        activeRoles.push({
          code: r.code,
          name: r.name,
          hierarchyLevel: Number(r.hierarchy_level),
          mencionId: r.mencion_id ?? null,
          mencionName: r.mencion_name ?? null,
        });
      }

      const redirectTo = resolveSafePostLoginRedirect({
        requestedNextPath: params.requestedNextPath,
        primaryRole: primaryRole.code,
        accessTier: matchedUser.access_tier,
      });

      return {
        ok: true,
        internalUserId: matchedUser.id,
        primaryRole: primaryRole.code,
        activeRoles,
        redirectTo,
      };
    });
  } catch (error) {
    devError("auth:verification", "Error SQL en verifyPreEnrolledAccess", error);
    return {
      ok: false,
      errorCode: isMissingTableError(error) ? "schema_not_ready" : "not_enrolled",
    };
  }
}
