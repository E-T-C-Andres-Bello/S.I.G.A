import { revalidatePath } from "next/cache";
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
    const updatedRow = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const scopedMencionId =
          scope.isScopedToSingleMencion ? (scope.selectedMencion?.id ?? null) : null;

        const res =
          parsed.data.observation !== undefined
            ? await client.query<{
                teacher_user_id: string;
                absence_date: string;
                observation: string | null;
              }>(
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
                    )
                  RETURNING ta_abs.teacher_user_id, ta_abs.absence_date::text AS absence_date, ta_abs.observation`,
                [
                  parsed.data.status,
                  profile.internalUserId,
                  parsed.data.observation,
                  id,
                  scopedMencionId,
                ]
              )
            : await client.query<{
                teacher_user_id: string;
                absence_date: string;
                observation: string | null;
              }>(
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
                    )
                  RETURNING ta_abs.teacher_user_id, ta_abs.absence_date::text AS absence_date, ta_abs.observation`,
                [parsed.data.status, profile.internalUserId, id, scopedMencionId]
              );

        const row = res.rows[0];
        if (!row) {
          return null;
        }

        if (
          parsed.data.status === "acknowledged" ||
          parsed.data.status === "reorganized"
        ) {
          const isReorg = parsed.data.status === "reorganized";
          const teacherTitle = isReorg
            ? "Suplencia o reorganización docente confirmada"
            : "Aviso de inasistencia acusado por Coordinación";
          const teacherBody = isReorg
            ? `Tu aviso de inasistencia del ${row.absence_date} fue marcado como reorganizado para garantizar cobertura académica.${row.observation ? ` Nota: ${row.observation}` : ""}`
            : `La coordinación académica acusó recibo de tu aviso de inasistencia del ${row.absence_date}.`;

          await client.query(
            `INSERT INTO public.notifications (
               recipient_user_id, category, title, body, action_url
             ) VALUES ($1::uuid, 'teacher_absence', $2, $3, '/docente/asistencia')`,
            [row.teacher_user_id, teacherTitle, teacherBody]
          );

          await client.query(
            `INSERT INTO public.notifications (
               recipient_user_id, category, title, body, action_url
             )
             SELECT DISTINCT e.student_user_id,
                    'teacher_absence',
                    $2,
                    $3,
                    '/estudiante'
               FROM public.teacher_assignments ta
               JOIN public.sections s ON s.id = ta.section_id
               JOIN public.school_years sy ON sy.id = ta.school_year_id
               JOIN public.enrollments e
                 ON e.section_id = s.id
                AND e.school_year_id = sy.id
              WHERE ta.teacher_user_id = $1::uuid
                AND ta.is_active = true
                AND sy.is_current = true
                AND s.deleted_at IS NULL
                AND e.enrollment_status = 'active'
                AND e.deleted_at IS NULL
                AND ($4::uuid IS NULL OR s.mencion_id = $4::uuid)`,
            [
              row.teacher_user_id,
              isReorg
                ? "Reorganización académica en tu sección"
                : "Aviso sobre jornada académica de tu sección",
              isReorg
                ? `Coordinación reorganizó las actividades del ${row.absence_date} para asegurar la continuidad de tus clases.`
                : `Coordinación tomó conocimiento de una contingencia docente para la fecha ${row.absence_date}. Consulta orientaciones en tu panel.`,
              scopedMencionId,
            ]
          );
        }

        return row;
      }
    );

    if (!updatedRow) {
      return NextResponse.json(
        { error: "Inasistencia no encontrada o fuera de tu mención asignada." },
        { status: 403 }
      );
    }

    revalidatePath("/analitica/mencion");
    revalidatePath("/docente");
    revalidatePath("/docente/asistencia");
    revalidatePath("/estudiante");
    revalidatePath("/notificaciones");

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No fue posible actualizar el estado de la inasistencia." },
      { status: 500 }
    );
  }
}
