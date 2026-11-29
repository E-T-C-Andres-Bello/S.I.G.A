"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import {
  assignTeacherSchema,
  batchPromoteSchema,
  controlEstudiosGradeSchema,
  createSchoolYearSchema,
  createSectionSchema,
  enrollStudentSchema,
  momentoStatusSchema,
  pendingAttemptSchema,
  schoolYearActionSchema,
  toggleStudentAccessSchema,
} from "./core-schemas";

export type CoreActionResult<T = unknown> =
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
  return { ok: true as const, profile };
}

function mapPgError(error: unknown, fallback: string): string {
  const msg =
    error && typeof error === "object" && "message" in error
      ? String((error as { message?: string }).message ?? "")
      : "";
  if (msg.includes("capaci") || msg.includes("cupos")) {
    return "La sección alcanzó su capacidad máxima de cupos.";
  }
  if (msg.includes("inscripción activa")) {
    return "El estudiante ya posee una inscripción activa en este año escolar.";
  }
  if (msg.includes("cédula")) {
    return "El formato de la cédula no es válido (ej. V12345678).";
  }
  return fallback;
}

export async function createSchoolYearAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = createSchoolYearSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos del período inválidos.",
    };
  }

  try {
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_gestionar_periodo_escolar", {
          p_action: "create",
          p_school_year_id: null,
          p_code: parsed.data.code,
          p_name: parsed.data.name,
          p_start_date: parsed.data.startDate,
          p_end_date: parsed.data.endDate,
        })
    );
    revalidatePath("/control-estudios/estructura");
    return { ok: true, data: res };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No fue posible crear el año escolar.") };
  }
}

export async function manageSchoolYearAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = schoolYearActionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud de período inválida." };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_gestionar_periodo_escolar", {
          p_action: parsed.data.action,
          p_school_year_id: parsed.data.schoolYearId,
        })
    );
    revalidatePath("/control-estudios/estructura");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No se pudo actualizar el año escolar.") };
  }
}

export async function manageMomentoStatusAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = momentoStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Estado de momento inválido." };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_gestionar_momento_estado", {
          p_momento_id: parsed.data.momentoId,
          p_new_status: parsed.data.newStatus,
          p_reason: parsed.data.reason ?? null,
        })
    );
    revalidatePath("/control-estudios/estructura");
    revalidatePath("/control-estudios/notas");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No se pudo actualizar el momento.") };
  }
}

export async function createSectionAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = createSectionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de sección inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `INSERT INTO public.sections (school_year_id, mencion_id, grade_year, section_letter, capacity)
           VALUES ($1::uuid, $2::uuid, $3::smallint, $4, $5::smallint)
           RETURNING id`,
          [
            parsed.data.schoolYearId,
            parsed.data.mencionId,
            parsed.data.gradeYear,
            parsed.data.sectionLetter,
            parsed.data.capacity,
          ]
        )
    );
    revalidatePath("/control-estudios/estructura");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No se pudo crear la sección (verifica que no esté duplicada).") };
  }
}

export async function assignTeacherAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = assignTeacherSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Datos de asignación docente inválidos." };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `INSERT INTO public.teacher_assignments (school_year_id, section_id, curriculum_subject_id, teacher_user_id, is_active)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, true)
           RETURNING id`,
          [
            parsed.data.schoolYearId,
            parsed.data.sectionId,
            parsed.data.curriculumSubjectId,
            parsed.data.teacherUserId,
          ]
        )
    );
    revalidatePath("/control-estudios/estructura");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No fue posible asignar la cátedra al docente.") };
  }
}

export async function enrollStudentAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = enrollStudentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de inscripción inválidos.",
    };
  }

  try {
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_inscribir_estudiante", {
          p_school_year_id: parsed.data.schoolYearId,
          p_section_id: parsed.data.sectionId,
          p_cedula: parsed.data.cedula,
          p_first_name: parsed.data.firstName,
          p_last_name: parsed.data.lastName,
          p_birth_date: parsed.data.birthDate ?? null,
          p_enrollment_type: parsed.data.enrollmentType,
          p_emergency_contact_name: parsed.data.emergencyContactName ?? null,
          p_emergency_contact_phone: parsed.data.emergencyContactPhone ?? null,
          p_emergency_contact_relationship:
            parsed.data.emergencyContactRelationship ?? null,
          p_ocr_metadata: parsed.data.ocrMetadata ?? {},
        })
    );
    revalidatePath("/control-estudios/inscripciones");
    return { ok: true, data: res };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No fue posible registrar la inscripción.") };
  }
}

export async function toggleStudentAccessTierAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = toggleStudentAccessSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Nivel de acceso inválido." };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `UPDATE public.users
              SET access_tier = $2,
                  updated_at = now()
            WHERE id = $1::uuid
              AND deleted_at IS NULL
            RETURNING id`,
          [parsed.data.studentUserId, parsed.data.accessTier]
        )
    );
    revalidatePath("/control-estudios/inscripciones");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No se pudo actualizar el acceso estudiantil.") };
  }
}

export async function batchPromoteStudentsAction(
  input: unknown
): Promise<CoreActionResult<{ processedCount: number; skippedCount: number }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = batchPromoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Selección de prosecución inválida.",
    };
  }

  try {
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ processedCount: number; skippedCount: number }>(
          client,
          "siga_prosecucion_anual",
          {
            p_source_section_id: parsed.data.sourceSectionId,
            p_target_school_year_id: parsed.data.targetSchoolYearId,
            p_target_section_id: parsed.data.targetSectionId ?? null,
            p_enrollment_ids: parsed.data.enrollmentIds,
            p_graduate_mode: parsed.data.graduateMode,
          }
        )
    );
    revalidatePath("/control-estudios/inscripciones");
    return { ok: true, data: res ?? { processedCount: 0, skippedCount: 0 } };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No fue posible ejecutar la prosecución por lotes.") };
  }
}

export async function saveControlEstudiosGradeAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = controlEstudiosGradeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Calificación o motivo inválido.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_registrar_nota_control_estudios", {
          p_enrollment_id: parsed.data.enrollmentId,
          p_curriculum_subject_id: parsed.data.curriculumSubjectId,
          p_momento_id: parsed.data.momentoId,
          p_final_numeric: parsed.data.finalNumeric ?? null,
          p_final_literal: parsed.data.finalLiteral ?? null,
          p_reason: parsed.data.reason,
        })
    );
    revalidatePath("/control-estudios/notas");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No fue posible guardar la calificación.") };
  }
}

export async function savePendingSubjectAttemptAction(
  input: unknown
): Promise<CoreActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = pendingAttemptSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de materia pendiente inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_registrar_materia_pendiente", {
          p_student_user_id: parsed.data.studentUserId,
          p_school_year_id: parsed.data.schoolYearId,
          p_curriculum_subject_id: parsed.data.curriculumSubjectId,
          p_attempt_number: parsed.data.attemptNumber,
          p_final_numeric: parsed.data.finalNumeric,
          p_exam_date: parsed.data.examDate ?? null,
        })
    );
    revalidatePath("/control-estudios/notas");
    return { ok: true };
  } catch (err) {
    return { ok: false, message: mapPgError(err, "No fue posible registrar el intento de materia pendiente.") };
  }
}

