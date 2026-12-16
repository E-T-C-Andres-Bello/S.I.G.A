"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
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
import { deleteLmsMaterialFileFromNeonStorage } from "@/lib/storage/neon-storage";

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

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (val) => {
      if (!val) return true;
      return /^https?:\/\//i.test(val) || val.startsWith("/");
    },
    { message: "El enlace debe iniciar con https:// o ser una ruta válida." }
  );

const liveLinkItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(2).max(120),
  platform: z.enum(["google_meet", "zoom", "jitsi", "youtube", "other"]),
  url: z
    .string()
    .trim()
    .min(8)
    .max(2000)
    .refine((val) => /^https?:\/\//i.test(val), {
      message: "El enlace de clase en vivo debe comenzar con https:// o http://",
    }),
  scheduleLabel: z.string().trim().max(140).default(""),
  sectionHint: z.string().trim().max(100).default(""),
});

const upsertCourseSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  welcomeMessage: z.string().trim().min(5).max(1500),
  aiTutorEnabled: z.boolean(),
  isPublished: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
  bannerUrl: safeHttpUrlSchema.nullable().optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color inválido.")
    .nullable()
    .optional(),
  coursePurpose: z.string().trim().max(2500).nullable().optional(),
  curricularCompetency: z.string().trim().max(2500).nullable().optional(),
  professionalCompetency: z.string().trim().max(2500).nullable().optional(),
  facilitatorBio: z.string().trim().max(1500).nullable().optional(),
  facilitatorEmail: z
    .string()
    .trim()
    .email("Correo de contacto inválido.")
    .max(160)
    .or(z.literal(""))
    .nullable()
    .optional(),
  facilitatorContactUrl: safeHttpUrlSchema.nullable().optional(),
  scheduleNotes: z.string().trim().max(1000).nullable().optional(),
  liveLinks: z.array(liveLinkItemSchema).max(12).optional(),
});

const initializeTemplateSchema = z.object({
  virtualCourseId: z.string().uuid(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createModuleSchema = z.object({
  virtualCourseId: z.string().uuid(),
  title: z.string().trim().min(2).max(140),
  summary: z.string().trim().max(600).nullable().optional(),
  sortOrder: z.number().int().min(0).max(500).default(0),
  isVisible: z.boolean().default(true),
  isHomeTab: z.boolean().default(false),
  courseSlug: z.string().trim().min(1).max(120),
});

const updateModuleSchema = z.object({
  moduleId: z.string().uuid(),
  title: z.string().trim().min(2).max(140),
  summary: z.string().trim().max(600).nullable().optional(),
  isVisible: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
});

const reorderModulesSchema = z.object({
  virtualCourseId: z.string().uuid(),
  orderedModuleIds: z.array(z.string().uuid()).min(1).max(60),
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

const MATERIAL_TYPES = [
  "pdf",
  "slides",
  "video_link",
  "code_snippet",
  "guide",
  "live_class",
  "url",
  "page",
  "label",
  "file",
] as const;

const createMaterialSchema = z.object({
  courseModuleId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  materialType: z.enum(MATERIAL_TYPES),
  storagePathOrUrl: z
    .string()
    .trim()
    .max(2000)
    .refine(
      (val) => {
        if (!val) return true;
        const lower = val.toLowerCase();
        return (
          !lower.startsWith("javascript:") &&
          !lower.startsWith("data:") &&
          !lower.startsWith("vbscript:")
        );
      },
      { message: "El enlace o ruta del recurso no es válido." }
    )
    .nullable()
    .optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  contentMarkdown: z.string().trim().max(12000).nullable().optional(),
  sectionGroup: z.string().trim().max(120).nullable().optional(),
  sortOrder: z.number().int().min(0).max(500).default(0),
  isVisible: z.boolean().default(true),
  fileStorageKey: z.string().trim().max(300).nullable().optional(),
  fileName: z.string().trim().max(200).nullable().optional(),
  fileMimeType: z.string().trim().max(160).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).max(20_000_000).nullable().optional(),
  liveScheduleLabel: z.string().trim().max(140).nullable().optional(),
  courseSlug: z.string().trim().min(1).max(120),
});

const updateMaterialSchema = createMaterialSchema
  .omit({ courseModuleId: true })
  .extend({
    materialId: z.string().uuid(),
  });

const toggleMaterialVisibilitySchema = z.object({
  materialId: z.string().uuid(),
  isVisible: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createAssignmentSchema = z.object({
  courseModuleId: z.string().uuid(),
  title: z.string().trim().min(3).max(180),
  instructions: z.string().trim().min(5).max(4000),
  dueAt: z.string().trim().nullable().optional(),
  allowLate: z.boolean().default(true),
  sectionGroup: z.string().trim().max(120).nullable().optional(),
  sortOrder: z.number().int().min(0).max(500).default(0),
  isVisible: z.boolean().default(true),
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

const updateAssignmentSchema = createAssignmentSchema
  .omit({ courseModuleId: true })
  .extend({
    assignmentId: z.string().uuid(),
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
  courseModuleId: z.string().uuid().nullable().optional(),
  sectionGroup: z.string().trim().max(120).nullable().optional(),
  sortOrder: z.number().int().min(0).max(500).default(0),
  title: z.string().trim().min(3).max(180),
  opensAt: z.string().trim().min(10),
  closesAt: z.string().trim().min(10),
  durationMinutes: z.number().int().min(5).max(240),
  maxAttempts: z.number().int().min(1).max(5),
  syncToEvaluationItemId: z.string().uuid().nullable().optional(),
  courseSlug: z.string().trim().min(1).max(120),
});

const updateExamSchema = createExamSchema
  .omit({ virtualCourseId: true })
  .extend({
    onlineExamId: z.string().uuid(),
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

const updateExamQuestionSchema = addExamQuestionSchema
  .omit({ onlineExamId: true, generatedByAi: true })
  .extend({
    questionId: z.string().uuid(),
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
  fileStorageKey: z.string().trim().max(300).nullable().optional(),
  fileName: z.string().trim().max(200).nullable().optional(),
  fileMimeType: z.string().trim().max(160).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).max(20_000_000).nullable().optional(),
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

const toggleCompletionSchema = z.object({
  virtualCourseId: z.string().uuid(),
  itemKind: z.enum(["material", "assignment", "exam", "forum"]),
  itemId: z.string().uuid(),
  completed: z.boolean(),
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

const TEACHER_OWN_COURSE_ERROR =
  "Solo puedes gestionar las asignaturas que impartes en el año escolar vigente.";

async function assertTeacherActiveRoleOwnsAssignment(
  client: PoolClient,
  profile: DashboardUserProfile,
  teacherAssignmentId: string
): Promise<boolean> {
  if (profile.primaryRole !== "docente") return true;
  const row = await querySingleRow<{ ok: number }>(
    client,
    `SELECT 1 AS ok
       FROM public.teacher_assignments ta
       JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
      WHERE ta.id = $1::uuid
        AND ta.teacher_user_id = $2::uuid
        AND ta.is_active = true
      LIMIT 1`,
    [teacherAssignmentId, profile.internalUserId]
  );
  return Boolean(row);
}

async function assertTeacherActiveRoleOwnsCourse(
  client: PoolClient,
  profile: DashboardUserProfile,
  virtualCourseId: string
): Promise<boolean> {
  if (profile.primaryRole !== "docente") return true;
  const row = await querySingleRow<{ ok: number }>(
    client,
    `SELECT 1 AS ok
       FROM public.virtual_courses vc
       JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
       JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
      WHERE vc.id = $1::uuid
        AND ta.teacher_user_id = $2::uuid
        AND ta.is_active = true
      LIMIT 1`,
    [virtualCourseId, profile.internalUserId]
  );
  return Boolean(row);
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
    const d = parsed.data;
    const txResult = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const allowed = await assertTeacherActiveRoleOwnsAssignment(
          client,
          auth.profile,
          d.teacherAssignmentId
        );
        if (!allowed) {
          return { forbidden: true as const, saved: null };
        }
        const saved = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.virtual_courses (
             teacher_assignment_id,
             welcome_message,
             ai_tutor_enabled,
             is_published,
             banner_url,
             accent_color,
             course_purpose,
             curricular_competency,
             professional_competency,
             facilitator_bio,
             facilitator_email,
             facilitator_contact_url,
             schedule_notes,
             live_links_json
           )
           VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)
           ON CONFLICT (teacher_assignment_id)
           DO UPDATE SET
             welcome_message = EXCLUDED.welcome_message,
             ai_tutor_enabled = EXCLUDED.ai_tutor_enabled,
             is_published = EXCLUDED.is_published,
             banner_url = COALESCE(EXCLUDED.banner_url, public.virtual_courses.banner_url),
             accent_color = COALESCE(EXCLUDED.accent_color, public.virtual_courses.accent_color),
             course_purpose = COALESCE(EXCLUDED.course_purpose, public.virtual_courses.course_purpose),
             curricular_competency = COALESCE(EXCLUDED.curricular_competency, public.virtual_courses.curricular_competency),
             professional_competency = COALESCE(EXCLUDED.professional_competency, public.virtual_courses.professional_competency),
             facilitator_bio = COALESCE(EXCLUDED.facilitator_bio, public.virtual_courses.facilitator_bio),
             facilitator_email = COALESCE(EXCLUDED.facilitator_email, public.virtual_courses.facilitator_email),
             facilitator_contact_url = COALESCE(EXCLUDED.facilitator_contact_url, public.virtual_courses.facilitator_contact_url),
             schedule_notes = COALESCE(EXCLUDED.schedule_notes, public.virtual_courses.schedule_notes),
             live_links_json = CASE
               WHEN $15::boolean THEN EXCLUDED.live_links_json
               ELSE public.virtual_courses.live_links_json
             END
           RETURNING id`,
          [
            d.teacherAssignmentId,
            d.welcomeMessage,
            d.aiTutorEnabled,
            d.isPublished,
            d.bannerUrl === undefined ? null : d.bannerUrl || null,
            d.accentColor === undefined ? null : d.accentColor || null,
            d.coursePurpose === undefined ? null : d.coursePurpose || null,
            d.curricularCompetency === undefined ? null : d.curricularCompetency || null,
            d.professionalCompetency === undefined ? null : d.professionalCompetency || null,
            d.facilitatorBio === undefined ? null : d.facilitatorBio || null,
            d.facilitatorEmail === undefined ? null : d.facilitatorEmail || null,
            d.facilitatorContactUrl === undefined ? null : d.facilitatorContactUrl || null,
            d.scheduleNotes === undefined ? null : d.scheduleNotes || null,
            JSON.stringify(d.liveLinks ?? []),
            d.liveLinks !== undefined,
          ]
        );
        return { forbidden: false as const, saved };
      }
    );

    if (txResult.forbidden) {
      return { ok: false, error: TEACHER_OWN_COURSE_ERROR };
    }
    if (!txResult.saved) {
      return { ok: false, error: "No fue posible guardar la configuración del curso." };
    }
    revalidateCourse(d.courseSlug);
    return {
      ok: true,
      data: { id: txResult.saved.id },
      message: d.isPublished
        ? "Curso virtual guardado y visible para tus estudiantes."
        : "Configuración del curso guardada como borrador.",
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "No fue posible guardar el curso virtual.";
    return { ok: false, error: msg };
  }
}

export async function initializeCourseTemplateAction(
  input: z.infer<typeof initializeTemplateSchema>
): Promise<ActionResult> {
  const parsed = initializeTemplateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador de curso inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    const allowed = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const ownsCourse = await assertTeacherActiveRoleOwnsCourse(
          client,
          auth.profile,
          parsed.data.virtualCourseId
        );
        if (!ownsCourse) return false;
        await callNeonRpcScalar(client, "siga_initialize_course_starter_template", {
          p_virtual_course_id: parsed.data.virtualCourseId,
        });
        return true;
      }
    );
    if (!allowed) {
      return { ok: false, error: TEACHER_OWN_COURSE_ERROR };
    }
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      message:
        "Estructura inicial creada con pestaña Inicio, bloques curriculares, foros y Tema 1.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo inicializar la estructura del curso.",
    };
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
    const txResult = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const ownsCourse = await assertTeacherActiveRoleOwnsCourse(
          client,
          auth.profile,
          parsed.data.virtualCourseId
        );
        if (!ownsCourse) {
          return { forbidden: true as const, row: null };
        }
        const row = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_modules (
             virtual_course_id, title, summary, sort_order, is_visible, is_home_tab
           )
           VALUES ($1::uuid, $2, $3, $4, $5, $6)
           RETURNING id`,
          [
            parsed.data.virtualCourseId,
            parsed.data.title,
            parsed.data.summary?.trim() || null,
            parsed.data.sortOrder,
            parsed.data.isVisible,
            parsed.data.isHomeTab,
          ]
        );
        return { forbidden: false as const, row };
      }
    );
    if (txResult.forbidden) return { ok: false, error: TEACHER_OWN_COURSE_ERROR };
    if (!txResult.row) return { ok: false, error: "No se pudo crear la sección." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: txResult.row.id }, message: "Sección añadida al curso." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear la sección.",
    };
  }
}

export async function updateCourseModuleAction(
  input: z.infer<typeof updateModuleSchema>
): Promise<ActionResult> {
  const parsed = updateModuleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_modules
              SET title = $2,
                  summary = $3,
                  is_visible = $4
            WHERE id = $1::uuid`,
          [
            parsed.data.moduleId,
            parsed.data.title,
            parsed.data.summary?.trim() || null,
            parsed.data.isVisible,
          ]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Sección actualizada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar la sección.",
    };
  }
}

export async function reorderCourseModulesAction(
  input: z.infer<typeof reorderModulesSchema>
): Promise<ActionResult> {
  const parsed = reorderModulesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Orden inválido." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    const allowed = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const ownsCourse = await assertTeacherActiveRoleOwnsCourse(
          client,
          auth.profile,
          parsed.data.virtualCourseId
        );
        if (!ownsCourse) return false;
        for (let idx = 0; idx < parsed.data.orderedModuleIds.length; idx += 1) {
          await client.query(
            `UPDATE public.course_modules
                SET sort_order = $3
              WHERE id = $1::uuid
                AND virtual_course_id = $2::uuid`,
            [parsed.data.orderedModuleIds[idx], parsed.data.virtualCourseId, idx]
          );
        }
        return true;
      }
    );
    if (!allowed) return { ok: false, error: TEACHER_OWN_COURSE_ERROR };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Orden de pestañas actualizado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo reordenar las pestañas.",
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
        ? "Sección visible para estudiantes."
        : "Sección ocultada temporalmente.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al actualizar la sección.",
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
    return { ok: true, message: "Sección eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar la sección.",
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

  const d = parsed.data;
  const needsResourceTarget = !["page", "label"].includes(d.materialType);
  if (
    needsResourceTarget &&
    !d.storagePathOrUrl?.trim() &&
    !d.fileStorageKey?.trim()
  ) {
    return {
      ok: false,
      error: "Agrega un enlace válido o sube un archivo para este recurso.",
    };
  }

  try {
    const ragStatus =
      d.materialType === "pdf" || d.materialType === "guide"
        ? "pending"
        : "not_applicable";
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_materials (
             course_module_id,
             title,
             material_type,
             storage_path_or_url,
             description,
             content_markdown,
             section_group,
             sort_order,
             is_visible,
             file_storage_key,
             file_name,
             file_mime_type,
             file_size_bytes,
             live_schedule_label,
             rag_status
           )
           VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           RETURNING id`,
          [
            d.courseModuleId,
            d.title,
            d.materialType,
            d.storagePathOrUrl?.trim() || null,
            d.description?.trim() || null,
            d.contentMarkdown?.trim() || null,
            d.sectionGroup?.trim() || null,
            d.sortOrder,
            d.isVisible,
            d.fileStorageKey?.trim() || null,
            d.fileName?.trim() || null,
            d.fileMimeType?.trim() || null,
            d.fileSizeBytes ?? null,
            d.liveScheduleLabel?.trim() || null,
            ragStatus,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo agregar el recurso." };
    revalidateCourse(d.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Recurso agregado al tema." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo agregar el recurso.",
    };
  }
}

export async function updateCourseMaterialAction(
  input: z.infer<typeof updateMaterialSchema>
): Promise<ActionResult> {
  const parsed = updateMaterialSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Recurso inválido." };
  }
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  const d = parsed.data;
  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_materials
              SET title = $2,
                  material_type = $3,
                  storage_path_or_url = $4,
                  description = $5,
                  content_markdown = $6,
                  section_group = $7,
                  sort_order = $8,
                  is_visible = $9,
                  file_storage_key = COALESCE($10, file_storage_key),
                  file_name = COALESCE($11, file_name),
                  file_mime_type = COALESCE($12, file_mime_type),
                  file_size_bytes = COALESCE($13, file_size_bytes),
                  live_schedule_label = $14
            WHERE id = $1::uuid`,
          [
            d.materialId,
            d.title,
            d.materialType,
            d.storagePathOrUrl?.trim() || null,
            d.description?.trim() || null,
            d.contentMarkdown?.trim() || null,
            d.sectionGroup?.trim() || null,
            d.sortOrder,
            d.isVisible,
            d.fileStorageKey?.trim() || null,
            d.fileName?.trim() || null,
            d.fileMimeType?.trim() || null,
            d.fileSizeBytes ?? null,
            d.liveScheduleLabel?.trim() || null,
          ]
        )
    );
    revalidateCourse(d.courseSlug);
    return { ok: true, message: "Recurso actualizado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar el recurso.",
    };
  }
}

export async function toggleMaterialVisibilityAction(
  input: z.infer<typeof toggleMaterialVisibilitySchema>
): Promise<ActionResult> {
  const parsed = toggleMaterialVisibilitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos inválidos." };
  const auth = await requireCourseStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_materials SET is_visible = $2 WHERE id = $1::uuid`,
          [parsed.data.materialId, parsed.data.isVisible]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      message: parsed.data.isVisible
        ? "Recurso visible para estudiantes."
        : "Recurso oculto para estudiantes.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al cambiar visibilidad.",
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
    const deletedRow = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ file_storage_key: string | null }>(
          client,
          `DELETE FROM public.course_materials
            WHERE id = $1::uuid
           RETURNING file_storage_key`,
          [parsed.data.id]
        )
    );
    if (deletedRow?.file_storage_key) {
      await deleteLmsMaterialFileFromNeonStorage(deletedRow.file_storage_key);
    }
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Recurso eliminado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar el recurso.",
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
             course_module_id, title, instructions, due_at, allow_late, rubric_json, section_group, sort_order, is_visible
           )
           VALUES ($1::uuid, $2, $3, $4::timestamptz, $5, $6::jsonb, $7, $8, $9)
           RETURNING id`,
          [
            parsed.data.courseModuleId,
            parsed.data.title,
            parsed.data.instructions,
            dueAtIso,
            parsed.data.allowLate,
            JSON.stringify(parsed.data.rubricItems),
            parsed.data.sectionGroup?.trim() || null,
            parsed.data.sortOrder,
            parsed.data.isVisible,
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
    return { ok: true, data: { id: row.id }, message: "Tarea asignada al tema." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear la tarea.",
    };
  }
}

export async function updateAssignmentAction(
  input: z.infer<typeof updateAssignmentSchema>
): Promise<ActionResult> {
  const parsed = updateAssignmentSchema.safeParse(input);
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
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        await client.query(
          `UPDATE public.assignments
              SET title = $2,
                  instructions = $3,
                  due_at = $4::timestamptz,
                  allow_late = $5,
                  rubric_json = $6::jsonb,
                  section_group = $7,
                  sort_order = $8,
                  is_visible = $9
            WHERE id = $1::uuid`,
          [
            parsed.data.assignmentId,
            parsed.data.title,
            parsed.data.instructions,
            dueAtIso,
            parsed.data.allowLate,
            JSON.stringify(parsed.data.rubricItems),
            parsed.data.sectionGroup?.trim() || null,
            parsed.data.sortOrder,
            parsed.data.isVisible,
          ]
        );

        await client.query(
          `UPDATE public.evaluation_items
              SET linked_assignment_id = NULL
            WHERE linked_assignment_id = $1::uuid`,
          [parsed.data.assignmentId]
        );
        if (parsed.data.evaluationItemId) {
          await client.query(
            `UPDATE public.evaluation_items
                SET linked_assignment_id = $2::uuid
              WHERE id = $1::uuid`,
            [parsed.data.evaluationItemId, parsed.data.assignmentId]
          );
        }
      }
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Tarea actualizada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar la tarea.",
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
          ((parsed.data.numericScore !== null &&
            parsed.data.numericScore !== undefined) ||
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
    const txResult = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const ownsCourse = await assertTeacherActiveRoleOwnsCourse(
          client,
          auth.profile,
          parsed.data.virtualCourseId
        );
        if (!ownsCourse) {
          return { forbidden: true as const, row: null };
        }
        const inserted = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.online_exams (
             virtual_course_id,
             course_module_id,
             section_group,
             sort_order,
             title,
             opens_at,
             closes_at,
             duration_minutes,
             max_attempts,
             sync_to_evaluation_item_id
           )
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::timestamptz, $7::timestamptz, $8, $9, $10::uuid)
           RETURNING id`,
          [
            parsed.data.virtualCourseId,
            parsed.data.courseModuleId ?? null,
            parsed.data.sectionGroup?.trim() || null,
            parsed.data.sortOrder,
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
        return { forbidden: false as const, row: inserted };
      }
    );
    if (txResult.forbidden) return { ok: false, error: TEACHER_OWN_COURSE_ERROR };
    if (!txResult.row) return { ok: false, error: "No se pudo crear el examen en línea." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: txResult.row.id }, message: "Examen en línea creado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el examen.",
    };
  }
}

export async function updateOnlineExamAction(
  input: z.infer<typeof updateExamSchema>
): Promise<ActionResult> {
  const parsed = updateExamSchema.safeParse(input);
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
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        await client.query(
          `UPDATE public.online_exams
              SET course_module_id = $2::uuid,
                  section_group = $3,
                  sort_order = $4,
                  title = $5,
                  opens_at = $6::timestamptz,
                  closes_at = $7::timestamptz,
                  duration_minutes = $8,
                  max_attempts = $9,
                  sync_to_evaluation_item_id = $10::uuid
            WHERE id = $1::uuid`,
          [
            parsed.data.onlineExamId,
            parsed.data.courseModuleId ?? null,
            parsed.data.sectionGroup?.trim() || null,
            parsed.data.sortOrder,
            parsed.data.title,
            new Date(opens).toISOString(),
            new Date(closes).toISOString(),
            parsed.data.durationMinutes,
            parsed.data.maxAttempts,
            parsed.data.syncToEvaluationItemId ?? null,
          ]
        );
        await client.query(
          `UPDATE public.evaluation_items
              SET linked_exam_id = NULL
            WHERE linked_exam_id = $1::uuid`,
          [parsed.data.onlineExamId]
        );
        if (parsed.data.syncToEvaluationItemId) {
          await client.query(
            `UPDATE public.evaluation_items
                SET linked_exam_id = $2::uuid
              WHERE id = $1::uuid`,
            [parsed.data.syncToEvaluationItemId, parsed.data.onlineExamId]
          );
        }
      }
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Examen actualizado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar el examen.",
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

export async function updateExamQuestionAction(
  input: z.infer<typeof updateExamQuestionSchema>
): Promise<ActionResult> {
  const parsed = updateExamQuestionSchema.safeParse(input);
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
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.exam_questions
              SET question_type = $2,
                  prompt = $3,
                  options_json = $4::jsonb,
                  correct_answer_json = $5::jsonb,
                  points = $6,
                  sort_order = $7
            WHERE id = $1::uuid`,
          [
            parsed.data.questionId,
            parsed.data.questionType,
            parsed.data.prompt,
            JSON.stringify(parsed.data.options),
            JSON.stringify(normalizedCorrect),
            parsed.data.points,
            parsed.data.sortOrder,
          ]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Pregunta actualizada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar la pregunta.",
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
  const hasFileUrl = Boolean(parsed.data.filePath?.trim());
  const hasUploadedFile = Boolean(parsed.data.fileStorageKey?.trim());
  if (!hasText && !hasFileUrl && !hasUploadedFile) {
    return {
      ok: false,
      error: "Debes escribir una respuesta, adjuntar un archivo o incluir un enlace válido.",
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
             assignment_id,
             enrollment_id,
             file_path,
             file_storage_key,
             file_name,
             file_mime_type,
             file_size_bytes,
             text_answer,
             is_late
           )
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (assignment_id, enrollment_id)
           DO UPDATE SET
             file_path = EXCLUDED.file_path,
             file_storage_key = COALESCE(EXCLUDED.file_storage_key, public.assignment_submissions.file_storage_key),
             file_name = COALESCE(EXCLUDED.file_name, public.assignment_submissions.file_name),
             file_mime_type = COALESCE(EXCLUDED.file_mime_type, public.assignment_submissions.file_mime_type),
             file_size_bytes = COALESCE(EXCLUDED.file_size_bytes, public.assignment_submissions.file_size_bytes),
             text_answer = EXCLUDED.text_answer,
             submitted_at = now(),
             is_late = EXCLUDED.is_late`,
          [
            parsed.data.assignmentId,
            enr.id,
            parsed.data.filePath?.trim() || null,
            parsed.data.fileStorageKey?.trim() || null,
            parsed.data.fileName?.trim() || null,
            parsed.data.fileMimeType?.trim() || null,
            parsed.data.fileSizeBytes ?? null,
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

export async function toggleCourseItemCompletionAction(
  input: z.infer<typeof toggleCompletionSchema>
): Promise<ActionResult<{ completed: boolean }>> {
  const parsed = toggleCompletionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida." };

  const auth = await requireVerifiedStudent();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        if (parsed.data.completed) {
          await client.query(
            `INSERT INTO public.course_item_completions (
               virtual_course_id, user_id, item_kind, item_id
             )
             VALUES ($1::uuid, $2::uuid, $3, $4::uuid)
             ON CONFLICT (user_id, item_kind, item_id) DO NOTHING`,
            [
              parsed.data.virtualCourseId,
              auth.profile.internalUserId,
              parsed.data.itemKind,
              parsed.data.itemId,
            ]
          );
        } else {
          await client.query(
            `DELETE FROM public.course_item_completions
              WHERE user_id = $1::uuid
                AND item_kind = $2
                AND item_id = $3::uuid`,
            [auth.profile.internalUserId, parsed.data.itemKind, parsed.data.itemId]
          );
        }
      }
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { completed: parsed.data.completed } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el estado de avance.",
    };
  }
}
