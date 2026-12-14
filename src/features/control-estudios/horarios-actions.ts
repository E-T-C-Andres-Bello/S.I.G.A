"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { isNeonDatabaseConfigured, querySingleRow, withUserDb } from "@/lib/db/neon";
import {
  clearSectionScheduleSchema,
  copySectionScheduleSchema,
  deleteScheduleBlockSchema,
  upsertScheduleBlockSchema,
} from "./horarios-schemas";

export type ScheduleActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; message: string };

async function getAuthorizedActor() {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, ["control_estudios", "direccion"], {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) {
    return { ok: false as const, message: auth.message };
  }
  if (!isNeonDatabaseConfigured()) {
    return { ok: false as const, message: "Servicio de datos no disponible." };
  }
  return { ok: true as const, profile };
}

function mapSchedulePgError(error: unknown, fallback: string): string {
  const errObj =
    error && typeof error === "object"
      ? (error as { code?: string; message?: string })
      : {};
  const code = errObj.code ?? "";
  const msg = String(errObj.message ?? "");

  if (msg.includes("El docente ya tiene otro bloque")) {
    return "El docente seleccionado ya tiene otra clase asignada en ese mismo día y horario.";
  }
  if (code === "23P01" || msg.includes("excl_section_schedules_no_overlap")) {
    return "Ya existe otro bloque programado para esta sección en ese mismo rango horario.";
  }
  if (msg.includes("no existe o está inactiva") || msg.includes("no corresponde")) {
    return "La asignación docente seleccionada no corresponde a esta sección o se encuentra inactiva.";
  }
  if (code === "23514") {
    return "El horario debe estar comprendido entre las 06:30 y las 18:00, con hora de fin posterior al inicio.";
  }
  if (code === "42501") {
    return "No cuentas con permisos suficientes para modificar horarios en esta sección.";
  }
  return fallback;
}

function revalidateSchedulePaths(): void {
  revalidatePath("/control-estudios/horarios");
  revalidatePath("/control-estudios/gestion");
  revalidatePath("/control-estudios");
  revalidatePath("/estudiante");
  revalidatePath("/docente");
}

export async function upsertScheduleBlockAction(
  input: unknown
): Promise<ScheduleActionResult<{ id: string }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = upsertScheduleBlockSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos del bloque horario.",
    };
  }

  const v = parsed.data;

  try {
    const saved = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        if (v.id) {
          return querySingleRow<{ id: string }>(
            client,
            `UPDATE public.section_schedules
                SET teacher_assignment_id = $1::uuid,
                    day_of_week = $2,
                    block_label = $3,
                    start_time = $4::time,
                    end_time = $5::time,
                    room_label = $6,
                    is_active = true
              WHERE id = $7::uuid
                AND school_year_id = $8::uuid
                AND section_id = $9::uuid
             RETURNING id`,
            [
              v.teacherAssignmentId,
              v.dayOfWeek,
              v.blockLabel,
              v.startTime,
              v.endTime,
              v.roomLabel,
              v.id,
              v.schoolYearId,
              v.sectionId,
            ]
          );
        }

        return querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.section_schedules (
             school_year_id,
             section_id,
             teacher_assignment_id,
             day_of_week,
             block_label,
             start_time,
             end_time,
             room_label,
             is_active
           )
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::time, $7::time, $8, true)
           RETURNING id`,
          [
            v.schoolYearId,
            v.sectionId,
            v.teacherAssignmentId,
            v.dayOfWeek,
            v.blockLabel,
            v.startTime,
            v.endTime,
            v.roomLabel,
          ]
        );
      }
    );

    if (!saved) {
      return {
        ok: false,
        message: "No se encontró el bloque horario indicado para actualizar.",
      };
    }

    revalidateSchedulePaths();
    return { ok: true, data: { id: saved.id } };
  } catch (err) {
    return {
      ok: false,
      message: mapSchedulePgError(err, "No fue posible guardar el bloque horario."),
    };
  }
}

export async function deleteScheduleBlockAction(
  input: unknown
): Promise<ScheduleActionResult<{ id: string }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = deleteScheduleBlockSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Identificador de bloque inválido." };
  }

  try {
    const deleted = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `DELETE FROM public.section_schedules
            WHERE id = $1::uuid
           RETURNING id`,
          [parsed.data.id]
        )
    );

    if (!deleted) {
      return {
        ok: false,
        message: "El bloque horario ya no existe o fue eliminado previamente.",
      };
    }

    revalidateSchedulePaths();
    return { ok: true, data: { id: deleted.id } };
  } catch (err) {
    return {
      ok: false,
      message: mapSchedulePgError(err, "No fue posible eliminar el bloque horario."),
    };
  }
}

export async function clearSectionScheduleAction(
  input: unknown
): Promise<ScheduleActionResult<{ deletedCount: number }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = clearSectionScheduleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Datos inválidos para limpiar el horario." };
  }

  try {
    const deletedCount = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        const res = await client.query(
          `DELETE FROM public.section_schedules
            WHERE school_year_id = $1::uuid
              AND section_id = $2::uuid`,
          [parsed.data.schoolYearId, parsed.data.sectionId]
        );
        return res.rowCount ?? 0;
      }
    );

    revalidateSchedulePaths();
    return { ok: true, data: { deletedCount } };
  } catch (err) {
    return {
      ok: false,
      message: mapSchedulePgError(
        err,
        "No fue posible limpiar los bloques de la sección."
      ),
    };
  }
}

export async function copySectionScheduleAction(
  input: unknown
): Promise<
  ScheduleActionResult<{
    copiedCount: number;
    skippedNoAssignment: number;
    skippedConflicts: number;
  }>
> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = copySectionScheduleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Datos inválidos para copiar el horario.",
    };
  }

  const { schoolYearId, sourceSectionId, targetSectionId, replaceExisting } =
    parsed.data;

  try {
    const summary = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        if (replaceExisting) {
          await client.query(
            `DELETE FROM public.section_schedules
              WHERE school_year_id = $1::uuid
                AND section_id = $2::uuid`,
            [schoolYearId, targetSectionId]
          );
        }

        const targetSectionRow = await querySingleRow<{
          grade_year: number;
          section_letter: string;
        }>(
          client,
          `SELECT grade_year, section_letter
             FROM public.sections
            WHERE id = $1::uuid
              AND school_year_id = $2::uuid
              AND deleted_at IS NULL
            LIMIT 1`,
          [targetSectionId, schoolYearId]
        );

        if (!targetSectionRow) {
          throw new Error("La sección destino no existe en este año escolar.");
        }

        const sourceBlocksRes = await client.query<{
          subject_id: string;
          day_of_week: number;
          block_label: string;
          start_time: string;
          end_time: string;
          room_label: string;
        }>(
          `SELECT cs.subject_id,
                  ss.day_of_week,
                  ss.block_label,
                  to_char(ss.start_time, 'HH24:MI') AS start_time,
                  to_char(ss.end_time, 'HH24:MI') AS end_time,
                  ss.room_label
             FROM public.section_schedules ss
             JOIN public.teacher_assignments ta ON ta.id = ss.teacher_assignment_id
             JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
            WHERE ss.school_year_id = $1::uuid
              AND ss.section_id = $2::uuid
              AND ss.is_active = true
            ORDER BY ss.day_of_week ASC, ss.start_time ASC`,
          [schoolYearId, sourceSectionId]
        );

        const targetAssignmentsRes = await client.query<{
          id: string;
          subject_id: string;
        }>(
          `SELECT ta.id, cs.subject_id
             FROM public.teacher_assignments ta
             JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
            WHERE ta.school_year_id = $1::uuid
              AND ta.section_id = $2::uuid
              AND ta.is_active = true`,
          [schoolYearId, targetSectionId]
        );

        const assignmentBySubject = new Map<string, string>();
        for (const row of targetAssignmentsRes.rows) {
          assignmentBySubject.set(row.subject_id, row.id);
        }

        let copiedCount = 0;
        let skippedNoAssignment = 0;
        let skippedConflicts = 0;
        const defaultTargetRoom = `Aula ${targetSectionRow.grade_year}-${targetSectionRow.section_letter}`;

        for (const src of sourceBlocksRes.rows) {
          const targetAssignmentId = assignmentBySubject.get(src.subject_id);
          if (!targetAssignmentId) {
            skippedNoAssignment += 1;
            continue;
          }

          const adjustedRoom = src.room_label.startsWith("Aula ")
            ? defaultTargetRoom
            : src.room_label;

          await client.query("SAVEPOINT sp_copy_slot");
          try {
            await client.query(
              `INSERT INTO public.section_schedules (
                 school_year_id,
                 section_id,
                 teacher_assignment_id,
                 day_of_week,
                 block_label,
                 start_time,
                 end_time,
                 room_label,
                 is_active
               )
               VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::time, $7::time, $8, true)`,
              [
                schoolYearId,
                targetSectionId,
                targetAssignmentId,
                src.day_of_week,
                src.block_label,
                src.start_time,
                src.end_time,
                adjustedRoom,
              ]
            );
            await client.query("RELEASE SAVEPOINT sp_copy_slot");
            copiedCount += 1;
          } catch (slotErr) {
            await client.query("ROLLBACK TO SAVEPOINT sp_copy_slot");
            await client.query("RELEASE SAVEPOINT sp_copy_slot");
            const pgCode =
              slotErr && typeof slotErr === "object" && "code" in slotErr
                ? String((slotErr as { code?: string }).code ?? "")
                : "";
            if (pgCode === "23P01") {
              skippedConflicts += 1;
            } else {
              throw slotErr;
            }
          }
        }

        return { copiedCount, skippedNoAssignment, skippedConflicts };
      }
    );

    revalidateSchedulePaths();
    return { ok: true, data: summary };
  } catch (err) {
    return {
      ok: false,
      message: mapSchedulePgError(
        err,
        "No fue posible copiar el horario hacia la sección destino."
      ),
    };
  }
}
