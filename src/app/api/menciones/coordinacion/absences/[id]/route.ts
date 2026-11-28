import { NextResponse } from "next/server";
import { z } from "zod";
import { updateTeacherAbsenceSchema } from "@/features/menciones/coordinacion-schemas";
import { resolveAuthorizedMencionScope } from "@/features/menciones/coordinacion-server";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";

const idSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      { error: "Sesión institucional requerida." },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }
  const { profile } = resolved;
  const scope = await resolveAuthorizedMencionScope(profile);
  if (!scope.ok) {
    return NextResponse.json({ error: scope.message }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const parsed = updateTeacherAbsenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 }
    );
  }

  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Servicio de datos no disponible." },
      { status: 503 }
    );
  }

  try {
    const updatedCount = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const scopedMencionId =
          scope.isScopedToSingleMencion ? (scope.selectedMencion?.id ?? null) : null;

        const res =
          parsed.data.observation !== undefined
            ? await client.query(
                `UPDATE public.teacher_absences ta_abs
                    SET status = $1,
                        reviewed_by = $2::uuid,
                        observation = $3
                  WHERE ta_abs.id = $4::uuid
                    AND (
                      $5::uuid IS NULL
                      OR EXISTS (
                        SELECT 1
                          FROM public.teacher_assignments ta
                          JOIN public.sections s ON s.id = ta.section_id
                         WHERE ta.teacher_user_id = ta_abs.teacher_user_id
                           AND ta.is_active = true
                           AND s.deleted_at IS NULL
                           AND s.mencion_id = $5::uuid
                      )
                    )`,
                [
                  parsed.data.status,
                  profile.internalUserId,
                  parsed.data.observation,
                  id,
                  scopedMencionId,
                ]
              )
            : await client.query(
                `UPDATE public.teacher_absences ta_abs
                    SET status = $1,
                        reviewed_by = $2::uuid
                  WHERE ta_abs.id = $3::uuid
                    AND (
                      $4::uuid IS NULL
                      OR EXISTS (
                        SELECT 1
                          FROM public.teacher_assignments ta
                          JOIN public.sections s ON s.id = ta.section_id
                         WHERE ta.teacher_user_id = ta_abs.teacher_user_id
                           AND ta.is_active = true
                           AND s.deleted_at IS NULL
                           AND s.mencion_id = $4::uuid
                      )
                    )`,
                [parsed.data.status, profile.internalUserId, id, scopedMencionId]
              );
        return res.rowCount ?? 0;
      }
    );

    if (updatedCount === 0) {
      return NextResponse.json(
        { error: "Inasistencia no encontrada o fuera de tu mención asignada." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No fue posible actualizar el estado de la inasistencia." },
      { status: 500 }
    );
  }
}
