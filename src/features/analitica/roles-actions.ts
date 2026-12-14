"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import {
  createStaffMemberSchema,
  manageUserRoleSchema,
  toggleStaffAccountStatusSchema,
  updateStaffMemberSchema,
} from "./roles-schemas";

export type RoleActionResult =
  | { ok: true; userId?: string }
  | { ok: false; message: string };

async function requireDireccionActor() {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, ["direccion"], {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) {
    return {
      ok: false as const,
      message:
        "Solo Dirección puede registrar personal, modificar sus datos o gestionar roles.",
    };
  }
  if (!isNeonDatabaseConfigured()) {
    return { ok: false as const, message: "Servicio de datos no disponible." };
  }
  return { ok: true as const, profile };
}

function mapStaffPgError(error: unknown, fallback: string): string {
  const errObj =
    error && typeof error === "object"
      ? (error as { code?: string; message?: string; constraint?: string })
      : {};
  const code = errObj.code ?? "";
  const msg = String(errObj.message ?? "");
  const constraint = String(errObj.constraint ?? "");

  if (code === "23505") {
    if (constraint.includes("cedula") || msg.includes("cedula")) {
      return "Ya existe un usuario registrado con esa cédula en el sistema.";
    }
    if (constraint.includes("email") || msg.includes("institutional_email")) {
      return "Ese correo institucional @etcandresbello.org ya pertenece a otro usuario.";
    }
    return "Ya existe un registro institucional con esa cédula o correo.";
  }

  if (code === "23514") {
    if (msg.includes("institutional_email")) {
      return "El correo debe pertenecer al dominio institucional @etcandresbello.org.";
    }
    if (msg.includes("cedula")) {
      return "El formato de la cédula no es válido (ej. V-12345678).";
    }
    return "Verifica los datos ingresados: hay campos fuera del formato esperado.";
  }

  if (code === "42501") {
    return "No cuentas con permisos de Dirección para realizar esta operación.";
  }

  if (msg.includes("último rol Dirección")) {
    return "No puede revocarse el último rol de Dirección activo.";
  }

  return fallback;
}

function revalidateStaffPaths(): void {
  revalidatePath("/analitica/roles");
  revalidatePath("/control-estudios/gestion");
  revalidatePath("/control-estudios/horarios");
  revalidatePath("/control-estudios/estructura");
  revalidatePath("/pasantias");
}

export async function manageUserRoleAction(
  input: unknown
): Promise<RoleActionResult> {
  const actor = await requireDireccionActor();
  if (!actor.ok) return actor;

  const parsed = manageUserRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Datos de rol inválidos." };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_gestionar_user_role", {
          p_target_user_id: parsed.data.targetUserId,
          p_role_code: parsed.data.roleCode,
          p_grant: parsed.data.grant,
          p_mencion_id: parsed.data.mencionId ?? null,
          p_valid_until: parsed.data.validUntil ?? null,
        })
    );
    revalidateStaffPaths();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: mapStaffPgError(err, "No fue posible actualizar el rol del usuario."),
    };
  }
}

export async function createStaffMemberAction(
  input: unknown
): Promise<RoleActionResult> {
  const actor = await requireDireccionActor();
  if (!actor.ok) return actor;

  const parsed = createStaffMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos del trabajador antes de guardar.",
    };
  }

  const v = parsed.data;

  try {
    const userId = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        const inserted = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.users (
             cedula,
             first_name,
             last_name,
             institutional_email,
             recovery_email,
             phone,
             access_tier,
             is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'verified_workspace', true)
           RETURNING id`,
          [
            v.cedula,
            v.firstName,
            v.lastName,
            v.institutionalEmail,
            v.recoveryEmail,
            v.phone,
          ]
        );

        if (!inserted) {
          throw new Error("No se pudo registrar la ficha del trabajador.");
        }

        await callNeonRpcScalar(client, "siga_gestionar_user_role", {
          p_target_user_id: inserted.id,
          p_role_code: v.initialRoleCode,
          p_grant: true,
          p_mencion_id:
            v.initialRoleCode === "coordinador_mencion"
              ? (v.mencionId ?? null)
              : null,
          p_valid_until: v.validUntil ?? null,
        });

        return inserted.id;
      }
    );

    revalidateStaffPaths();
    return { ok: true, userId };
  } catch (err) {
    return {
      ok: false,
      message: mapStaffPgError(
        err,
        "No fue posible registrar al trabajador en el directorio."
      ),
    };
  }
}

export async function updateStaffMemberAction(
  input: unknown
): Promise<RoleActionResult> {
  const actor = await requireDireccionActor();
  if (!actor.ok) return actor;

  const parsed = updateStaffMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos editados antes de guardar.",
    };
  }

  const v = parsed.data;

  try {
    const updated = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `UPDATE public.users
              SET first_name = $1,
                  last_name = $2,
                  cedula = $3,
                  institutional_email = $4,
                  phone = $5,
                  recovery_email = $6
            WHERE id = $7::uuid
              AND deleted_at IS NULL
           RETURNING id`,
          [
            v.firstName,
            v.lastName,
            v.cedula,
            v.institutionalEmail,
            v.phone,
            v.recoveryEmail,
            v.targetUserId,
          ]
        )
    );

    if (!updated) {
      return {
        ok: false,
        message: "No se encontró el registro del trabajador para actualizar.",
      };
    }

    revalidateStaffPaths();
    return { ok: true, userId: updated.id };
  } catch (err) {
    return {
      ok: false,
      message: mapStaffPgError(
        err,
        "No fue posible actualizar los datos del trabajador."
      ),
    };
  }
}

export async function toggleStaffAccountStatusAction(
  input: unknown
): Promise<RoleActionResult> {
  const actor = await requireDireccionActor();
  if (!actor.ok) return actor;

  const parsed = toggleStaffAccountStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud de cambio de estado inválida." };
  }

  const { targetUserId, status } = parsed.data;

  if (status === "suspended" && targetUserId === actor.profile.internalUserId) {
    return {
      ok: false,
      message: "No puedes suspender tu propia cuenta institucional.",
    };
  }

  try {
    const result = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        if (status === "suspended") {
          const targetHasDireccion = await querySingleRow<{ id: string }>(
            client,
            `SELECT ur.id
               FROM public.user_roles ur
               JOIN public.roles r ON r.id = ur.role_id
              WHERE ur.user_id = $1::uuid
                AND ur.is_active = true
                AND r.code = 'direccion'
              LIMIT 1`,
            [targetUserId]
          );

          if (targetHasDireccion) {
            const otherDirectors = await querySingleRow<{ total: number }>(
              client,
              `SELECT COUNT(DISTINCT u.id)::int AS total
                 FROM public.users u
                 JOIN public.user_roles ur ON ur.user_id = u.id
                 JOIN public.roles r ON r.id = ur.role_id
                WHERE u.id <> $1::uuid
                  AND u.deleted_at IS NULL
                  AND u.is_active = true
                  AND u.access_tier <> 'suspended'
                  AND ur.is_active = true
                  AND r.code = 'direccion'`,
              [targetUserId]
            );

            if ((otherDirectors?.total ?? 0) < 1) {
              return {
                ok: false as const,
                message:
                  "No puede suspenderse la cuenta del último Director activo del plantel.",
              };
            }
          }
        }

        const nextIsActive = status === "active";
        const nextAccessTier =
          status === "active" ? "verified_workspace" : "suspended";

        const updated = await querySingleRow<{ id: string }>(
          client,
          `UPDATE public.users
              SET is_active = $1,
                  access_tier = $2
            WHERE id = $3::uuid
              AND deleted_at IS NULL
           RETURNING id`,
          [nextIsActive, nextAccessTier, targetUserId]
        );

        if (!updated) {
          return {
            ok: false as const,
            message: "No se encontró el usuario indicado.",
          };
        }

        return { ok: true as const, userId: updated.id };
      }
    );

    if (!result.ok) {
      return result;
    }

    revalidateStaffPaths();
    return { ok: true, userId: result.userId };
  } catch (err) {
    return {
      ok: false,
      message: mapStaffPgError(
        err,
        "No fue posible actualizar el estado de la cuenta."
      ),
    };
  }
}
