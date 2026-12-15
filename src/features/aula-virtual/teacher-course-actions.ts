"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ExamQuestionType } from "./teacher-course-types";
import {
  resolveDashboardUserContextOrNull,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  callNeonRpcTable,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";

type ActionResult<T = undefined> = T extends undefined
  ? { ok: true; message?: string } | { ok: false; error: string }
  : { ok: true; data: T; message?: string } | { ok: false; error: string };

const TEACHER_ALLOWED_ROLES = [
  "docente",
  "coordinador_mencion",
  "subdirector_academico",
  "subdirector_tecnico",
  "direccion",
] as const;

const upsertCourseSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  welcomeMessage: z.string().trim().min(5).max(1500),
  aiTutorEnabled: z.boolean(),
  isPublished: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createModuleSchema = z.object({
  virtualCourseId: z.string().uuid(),
  title: z.string().trim().min(2).max(140),
  sortOrder: z.number().int().min(0).max(500).default(0),
  isVisible: z.boolean().default(true),
  courseSlug: z.string().trim().min(1).max(120),
});

const toggleModuleSchema = z.object({
  moduleId: z.string().uuid(),
  isVisible: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
});

const deleteIdSchema = z.object({
  id: z.string().uuid(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createMaterialSchema = z.object({
  courseModuleId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  materialType: z.enum(["pdf", "slides", "video_link", "code_snippet", "guide"]),
  storagePathOrUrl: z
    .string()
    .trim()
    .min(3)
    .max(2000)
    .refine(
      (val) => {
        const lower = val.toLowerCase();
        return (
          !lower.startsWith("javascript:") &&
          !lower.startsWith("data:") &&
          !lower.startsWith("vbscript:")
        );
      },
      { message: "El enlace o ruta del recurso no es válido." }
    ),
  courseSlug: z.string().trim().min(1).max(120),
});

const createAssignmentSchema = z.object({
  courseModuleId: z.string().uuid(),
  title: z.string().trim().min(3).max(180),
  instructions: z.string().trim().min(5).max(4000),
  dueAt: z.string().trim().nullable().optional(),
  allowLate: z.boolean().default(true),
  rubricItems: z
    .array(
      z.object({
        criteria: z.string().trim().min(1).max(200),
        maxPoints: z.number().min(0.5).max(20),
      })
    )
    .max(12)
    .default([]),
  evaluationItemId: z.string().uuid().nullable().optional(),
  courseSlug: z.string().trim().min(1).max(120),
});

const gradeSubmissionSchema = z.object({
  submissionId: z.string().uuid(),
  enrollmentId: z.string().uuid(),
  teacherFeedback: z.string().trim().max(1500).nullable().optional(),
  evaluationItemId: z.string().uuid().nullable().optional(),
  numericScore: z.number().min(0).max(20).nullable().optional(),
  literalGrade: z.enum(["A", "B", "C", "D", "E"]).nullable().optional(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createExamSchema = z.object({
  virtualCourseId: z.string().uuid(),
  title: z.string().trim().min(3).max(180),
  opensAt: z.string().trim().min(10),
  closesAt: z.string().trim().min(10),
  durationMinutes: z.number().int().min(5).max(240),
  maxAttempts: z.number().int().min(1).max(5),
  syncToEvaluationItemId: z.string().uuid().nullable().optional(),
  courseSlug: z.string().trim().min(1).max(120),
});

const addExamQuestionSchema = z.object({
  onlineExamId: z.string().uuid(),
  questionType: z.enum(["single_choice", "multiple_choice", "true_false"]),
  prompt: z.string().trim().min(3).max(1500),
  options: z.array(z.string().trim().min(1).max(400)).min(2).max(6),
  correctAnswer: z.union([
    z.number().int().min(0).max(5),
    z.array(z.number().int().min(0).max(5)).min(1).max(6),
  ]),
  points: z.number().min(0.5).max(20),
  generatedByAi: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(200).default(0),
  courseSlug: z.string().trim().min(1).max(120),
});

const studentSubmitAssignmentSchema = z.object({
  assignmentId: z.string().uuid(),
  textAnswer: z.string().trim().max(4000).nullable().optional(),
  filePath: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => {
        const lower = val.toLowerCase();
        return !lower.startsWith("javascript:") && !lower.startsWith("data:");
      },
      { message: "El enlace adjunto no es válido." }
    )
    .nullable()
    .optional(),
  courseSlug: z.string().trim().min(1).max(120),
});

const studentSubmitExamSchema = z.object({
  onlineExamId: z.string().uuid(),
  answers: z.record(
    z.string().uuid(),
    z.union([z.number().int().min(0), z.array(z.number().int().min(0))])
  ),
  courseSlug: z.string().trim().min(1).max(120),
});

async function requireCourseStaff(): Promise<
  { ok: true; profile: DashboardUserProfile } | { ok: false; error: string }
> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, error: "Sesión institucional requerida." };
  }
  const check = assertAuthorizedRole(resolved.profile, [...TEACHER_ALLOWED_ROLES], {
    requireVerifiedWorkspace: true,
  });
  if (!check.ok) {
    return {
      ok: false,
      error: "No tienes autorización para gestionar este curso virtual.",
    };
  }
  return { ok: true, profile: resolved.profile };
}

async function requireVerifiedStudent(): Promise<
  { ok: true; profile: DashboardUserProfile } | { ok: false; error: string }
> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, error: "Sesión institucional requerida." };
  }
  const check = assertAuthorizedRole(resolved.profile, ["estudiante"], {
    requireVerifiedWorkspace: true,
  });
  if (!check.ok) {
    return { ok: false, error: "Requiere matrícula estudiantil verificada." };
  }
  return { ok: true, profile: resolved.profile };
}

function revalidateCourse(courseSlug: string) {
  revalidatePath(`/aula-virtual/${encodeURIComponent(courseSlug)}`);
  revalidatePath("/aula-virtual");
}

export async function upsertVirtualCourseAction(
  input: z.infer<typeof upsertCourseSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = upsertCourseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.virtual_courses (
             teacher_assignment_id, welcome_message, ai_tutor_enabled, is_published
           )
           VALUES ($1::uuid, $2, $3, $4)
           ON CONFLICT (teacher_assignment_id)
           DO UPDATE SET
             welcome_message = EXCLUDED.welcome_message,
             ai_tutor_enabled = EXCLUDED.ai_tutor_enabled,
             is_published = EXCLUDED.is_published
           RETURNING id`,
          [
            parsed.data.teacherAssignmentId,
            parsed.data.welcomeMessage,
            parsed.data.aiTutorEnabled,
            parsed.data.isPublished,
          ]
        )
    );
    if (!row) {
      return { ok: false, error: "No fue posible guardar la configuración del curso." };
    }
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      data: { id: row.id },
      message: parsed.data.isPublished
        ? "Curso virtual publicado para tus estudiantes."
        : "Configuración del curso guardada como borrador.",
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "No fue posible guardar el curso virtual.";
    return { ok: false, error: msg };
  }
}

export async function createCourseModuleAction(
  input: z.infer<typeof createModuleSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = createModuleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_modules (virtual_course_id, title, sort_order, is_visible)
           VALUES ($1::uuid, $2, $3, $4)
           RETURNING id`,
          [
            parsed.data.virtualCourseId,
            parsed.data.title,
            parsed.data.sortOrder,
            parsed.data.isVisible,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo crear la unidad." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Unidad creada en el curso." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear la unidad.",
    };
  }
}

export async function toggleModuleVisibilityAction(
  input: z.infer<typeof toggleModuleSchema>
): Promise<ActionResult> {
  const parsed = toggleModuleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos inválidos." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_modules SET is_visible = $2 WHERE id = $1::uuid`,
          [parsed.data.moduleId, parsed.data.isVisible]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      message: parsed.data.isVisible
        ? "Unidad visible para estudiantes."
        : "Unidad ocultada temporalmente.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al actualizar la unidad.",
    };
  }
}

export async function deleteCourseModuleAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ActionResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.course_modules WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Unidad eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar la unidad.",
    };
  }
}

export async function createCourseMaterialAction(
  input: z.infer<typeof createMaterialSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = createMaterialSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Recurso inválido." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    const ragStatus =
      parsed.data.materialType === "pdf" || parsed.data.materialType === "guide"
        ? "pending"
        : "not_applicable";
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_materials (
             course_module_id, title, material_type, storage_path_or_url, rag_status
           )
           VALUES ($1::uuid, $2, $3, $4, $5)
           RETURNING id`,
          [
            parsed.data.courseModuleId,
            parsed.data.title,
            parsed.data.materialType,
            parsed.data.storagePathOrUrl,
            ragStatus,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo agregar el material." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Material agregado a la unidad." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo agregar el material.",
    };
  }
}

export async function deleteCourseMaterialAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ActionResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.course_materials WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Material eliminado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar el material.",
    };
  }
}

export async function createAssignmentAction(
  input: z.infer<typeof createAssignmentSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = createAssignmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de tarea inválidos." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  const dueAtIso = parsed.data.dueAt ? new Date(parsed.data.dueAt).toISOString() : null;
  if (parsed.data.dueAt && (!dueAtIso || Number.isNaN(Date.parse(parsed.data.dueAt)))) {
    return { ok: false, error: "Fecha de entrega inválida." };
  }

  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const inserted = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.assignments (
             course_module_id, title, instructions, due_at, allow_late, rubric_json
           )
           VALUES ($1::uuid, $2, $3, $4::timestamptz, $5, $6::jsonb)
           RETURNING id`,
          [
            parsed.data.courseModuleId,
            parsed.data.title,
            parsed.data.instructions,
            dueAtIso,
            parsed.data.allowLate,
            JSON.stringify(parsed.data.rubricItems),
          ]
        );
        if (inserted && parsed.data.evaluationItemId) {
          await client.query(
            `UPDATE public.evaluation_items
                SET linked_assignment_id = $2::uuid
              WHERE id = $1::uuid`,
            [parsed.data.evaluationItemId, inserted.id]
          );
        }
        return inserted;
      }
    );
    if (!row) return { ok: false, error: "No se pudo crear la tarea." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Tarea asignada al módulo." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear la tarea.",
    };
  }
}

export async function deleteAssignmentAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ActionResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.assignments WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Tarea eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar la tarea.",
    };
  }
}

export async function gradeAssignmentSubmissionAction(
  input: z.infer<typeof gradeSubmissionSchema>
): Promise<ActionResult> {
  const parsed = gradeSubmissionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Calificación inválida." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        await client.query(
          `UPDATE public.assignment_submissions
              SET teacher_feedback = $2
            WHERE id = $1::uuid`,
          [parsed.data.submissionId, parsed.data.teacherFeedback ?? null]
        );

        if (
          parsed.data.evaluationItemId &&
          (parsed.data.numericScore !== null &&
            parsed.data.numericScore !== undefined ||
            parsed.data.literalGrade)
        ) {
          await callNeonRpcScalar(client, "siga_registrar_nota", {
            p_evaluation_item_id: parsed.data.evaluationItemId,
            p_enrollment_id: parsed.data.enrollmentId,
            p_numeric_score: parsed.data.numericScore ?? null,
            p_literal_grade: parsed.data.literalGrade ?? null,
            p_source: "lms_assignment",
            p_reason: "Evaluación de entrega en Aula Virtual",
          });
        }
      }
    );
    revalidateCourse(parsed.data.courseSlug);
    revalidatePath("/docente/notas");
    return {
      ok: true,
      message: parsed.data.evaluationItemId
        ? "Retroalimentación y calificación sincronizadas con la planilla."
        : "Retroalimentación guardada correctamente.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No fue posible registrar la evaluación de la entrega.",
    };
  }
}

export async function createOnlineExamAction(
  input: z.infer<typeof createExamSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = createExamSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos del examen inválidos." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  const opens = Date.parse(parsed.data.opensAt);
  const closes = Date.parse(parsed.data.closesAt);
  if (Number.isNaN(opens) || Number.isNaN(closes) || closes <= opens) {
    return {
      ok: false,
      error: "La fecha de cierre debe ser posterior a la fecha de apertura.",
    };
  }

  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const inserted = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.online_exams (
             virtual_course_id, title, opens_at, closes_at, duration_minutes, max_attempts, sync_to_evaluation_item_id
           )
           VALUES ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5, $6, $7::uuid)
           RETURNING id`,
          [
            parsed.data.virtualCourseId,
            parsed.data.title,
            new Date(opens).toISOString(),
            new Date(closes).toISOString(),
            parsed.data.durationMinutes,
            parsed.data.maxAttempts,
            parsed.data.syncToEvaluationItemId ?? null,
          ]
        );
        if (inserted && parsed.data.syncToEvaluationItemId) {
          await client.query(
            `UPDATE public.evaluation_items
                SET linked_exam_id = $2::uuid
              WHERE id = $1::uuid`,
            [parsed.data.syncToEvaluationItemId, inserted.id]
          );
        }
        return inserted;
      }
    );
    if (!row) return { ok: false, error: "No se pudo crear el examen en línea." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Examen en línea creado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el examen.",
    };
  }
}

export async function deleteOnlineExamAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ActionResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.online_exams WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Examen eliminado." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el examen (puede tener intentos registrados).",
    };
  }
}

export async function addExamQuestionAction(
  input: z.infer<typeof addExamQuestionSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = addExamQuestionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pregunta inválida." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  const normalizedCorrect =
    parsed.data.questionType === "multiple_choice"
      ? (Array.isArray(parsed.data.correctAnswer)
          ? parsed.data.correctAnswer
          : [parsed.data.correctAnswer]
        ).sort((a, b) => a - b)
      : Array.isArray(parsed.data.correctAnswer)
        ? (parsed.data.correctAnswer[0] ?? 0)
        : parsed.data.correctAnswer;

  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.exam_questions (
             online_exam_id, question_type, prompt, options_json, correct_answer_json, points, generated_by_ai, sort_order
           )
           VALUES ($1::uuid, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8)
           RETURNING id`,
          [
            parsed.data.onlineExamId,
            parsed.data.questionType,
            parsed.data.prompt,
            JSON.stringify(parsed.data.options),
            JSON.stringify(normalizedCorrect),
            parsed.data.points,
            parsed.data.generatedByAi,
            parsed.data.sortOrder,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo guardar la pregunta." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Pregunta añadida al examen." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo guardar la pregunta.",
    };
  }
}

export async function deleteExamQuestionAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ActionResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.exam_questions WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Pregunta eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar la pregunta.",
    };
  }
}

export async function submitStudentAssignmentAction(
  input: z.infer<typeof studentSubmitAssignmentSchema>
): Promise<ActionResult> {
  const parsed = studentSubmitAssignmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Entrega inválida." };
  }
  const hasText = Boolean(parsed.data.textAnswer?.trim());
  const hasFile = Boolean(parsed.data.filePath?.trim());
  if (!hasText && !hasFile) {
    return {
      ok: false,
      error: "Debes escribir una respuesta o adjuntar un enlace válido.",
    };
  }

  const auth = await requireVerifiedStudent();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const enr = await querySingleRow<{ id: string }>(
          client,
          `SELECT e.id
             FROM public.enrollments e
             JOIN public.school_years sy ON sy.id = e.school_year_id AND sy.is_current = true
            WHERE e.student_user_id = $1::uuid
              AND e.deleted_at IS NULL
            ORDER BY e.created_at DESC
            LIMIT 1`,
          [auth.profile.internalUserId]
        );
        if (!enr) throw new Error("No tienes matrícula activa en este año escolar.");

        const asg = await querySingleRow<{
          due_at: string | null;
          allow_late: boolean;
        }>(
          client,
          `SELECT due_at, allow_late FROM public.assignments WHERE id = $1::uuid LIMIT 1`,
          [parsed.data.assignmentId]
        );
        if (!asg) throw new Error("Actividad no encontrada.");

        const isLate = Boolean(asg.due_at && Date.now() > Date.parse(asg.due_at));
        if (isLate && !asg.allow_late) {
          throw new Error("El plazo de entrega de esta actividad ya cerró.");
        }

        await client.query(
          `INSERT INTO public.assignment_submissions (
             assignment_id, enrollment_id, file_path, text_answer, is_late
           )
           VALUES ($1::uuid, $2::uuid, $3, $4, $5)
           ON CONFLICT (assignment_id, enrollment_id)
           DO UPDATE SET
             file_path = EXCLUDED.file_path,
             text_answer = EXCLUDED.text_answer,
             submitted_at = now(),
             is_late = EXCLUDED.is_late`,
          [
            parsed.data.assignmentId,
            enr.id,
            parsed.data.filePath?.trim() || null,
            parsed.data.textAnswer?.trim() || null,
            isLate,
          ]
        );
      }
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Entrega registrada correctamente." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo enviar la entrega.",
    };
  }
}

export async function startStudentExamAction(
  onlineExamId: string
): Promise<
  ActionResult<
    Array<{
      id: string;
      questionType: ExamQuestionType;
      prompt: string;
      options: string[];
      points: number;
      sortOrder: number;
    }>
  >
> {
  if (!z.string().uuid().safeParse(onlineExamId).success) {
    return { ok: false, error: "Identificador de examen inválido." };
  }
  const auth = await requireVerifiedStudent();
  if (!auth.ok) return auth;

  try {
    const rows = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        callNeonRpcTable<{
          id: string;
          question_type: ExamQuestionType;
          prompt: string;
          options_json: unknown;
          points: string | number;
          sort_order: number;
        }>(client, "siga_get_exam_questions_student", {
          p_online_exam_id: onlineExamId,
        })
    );

    return {
      ok: true,
      data: rows.map((r) => ({
        id: r.id,
        questionType: r.question_type,
        prompt: r.prompt,
        options: Array.isArray(r.options_json)
          ? r.options_json.map((o) => String(o ?? ""))
          : [],
        points: Number(r.points),
        sortOrder: r.sort_order,
      })),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No fue posible cargar las preguntas del examen.",
    };
  }
}

export async function submitStudentExamAction(
  input: z.infer<typeof studentSubmitExamSchema>
): Promise<ActionResult<{ score: number }>> {
  const parsed = studentSubmitExamSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Respuestas inválidas." };
  const auth = await requireVerifiedStudent();
  if (!auth.ok) return auth;

  const normalizedAnswers: Record<string, number | number[]> = {};
  for (const [k, v] of Object.entries(parsed.data.answers)) {
    normalizedAnswers[k] = Array.isArray(v)
      ? [...v].sort((a, b) => a - b)
      : v;
  }

  try {
    const result = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ success: boolean; attempt_id: string; score: number }>(
          client,
          "siga_submit_exam_attempt",
          {
            p_online_exam_id: parsed.data.onlineExamId,
            p_answers: JSON.stringify(normalizedAnswers),
          }
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      data: { score: Number(result?.score ?? 0) },
      message: `Examen enviado y calificado automáticamente: ${Number(result?.score ?? 0).toFixed(2)} / 20 pts.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo registrar el intento del examen.",
    };
  }
}
