"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withServiceDb,
  withUserDb,
} from "@/lib/db/neon";
import { devError } from "@/lib/dev-logger";
import {
  queryEvaluationPlanOnClient,
  queryGradebookMatrixOnClient,
  querySectionAttendanceContextOnClient,
} from "./docente-service";
import type {
  ClassDiaryEntryDto,
  EvaluationItemDto,
  EvaluationPlanDto,
  EvaluationType,
  GradebookMatrixDto,
  SectionStudentItem,
  TeacherAbsenceDto,
} from "./types";

const ALLOWED_DOCENTE_ROLES = [
  "docente",
  "coordinador_mencion",
  "subdirector_academico",
  "direccion",
] as const;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isoDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "La fecha debe tener formato AAAA-MM-DD.");

const evaluationItemSchema = z.object({
  id: z.string().uuid().optional(),
  title: z
    .string()
    .trim()
    .min(3, "El título de la actividad debe tener al menos 3 caracteres")
    .max(180, "El título de la actividad no puede superar 180 caracteres"),
  evaluationType: z.enum([
    "exam_online",
    "assignment_lms",
    "lab_mention",
    "classroom_activity",
    "project",
  ]),
  weightPercent: z
    .number()
    .min(1, "El porcentaje mínimo es 1 %")
    .max(100, "El porcentaje máximo es 100 %"),
  maxPoints: z.number().min(1).max(20).default(20),
  scheduledDate: isoDateSchema.nullable().optional(),
});

const saveEvaluationPlanSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(3, "El título del plan es requerido")
    .max(180, "El título del plan no puede superar 180 caracteres"),
  status: z.enum(["draft", "published"]).default("draft"),
  planningAiNotes: z.string().trim().max(4000).nullable().optional(),
  items: z
    .array(evaluationItemSchema)
    .min(1, "Debe incluir al menos una actividad evaluativa")
    .max(25, "No puedes incluir más de 25 actividades en un mismo momento"),
});

export type SaveEvaluationPlanInput = z.infer<typeof saveEvaluationPlanSchema>;

const getEvaluationPlanArgsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
});

function formatIsoToDdMmYyyy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export async function getEvaluationPlanAction(
  teacherAssignmentId: string,
  momentoId: string
): Promise<EvaluationPlanDto | null> {
  try {
    const args = getEvaluationPlanArgsSchema.safeParse({
      teacherAssignmentId,
      momentoId,
    });
    if (!args.success) return null;

    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok || !isNeonDatabaseConfigured()) return null;

    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        queryEvaluationPlanOnClient(
          client,
          profile.internalUserId,
          args.data.teacherAssignmentId,
          args.data.momentoId
        )
    );
  } catch (err) {
    devError("docente:get-plan", "Error consultando plan de evaluación", err);
    return null;
  }
}

export async function saveEvaluationPlanAction(
  rawInput: SaveEvaluationPlanInput
): Promise<{
  success: boolean;
  message: string;
  planId?: string;
  plan?: EvaluationPlanDto | null;
}> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Error de conexión con el servidor institucional." };
    }

    const validated = saveEvaluationPlanSchema.parse(rawInput);

    const totalWeight = validated.items.reduce((acc, item) => acc + item.weightPercent, 0);
    if (validated.status === "published" && Math.round(totalWeight * 100) !== 10000) {
      return {
        success: false,
        message: `Para publicar el plan oficial, la suma de las ponderaciones debe ser exactamente 100 % (Suma actual: ${totalWeight.toFixed(1)} %).`,
      };
    }

    const result = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignmentCheck = await querySingleRow<{
          id: string;
          school_year_id: string;
          sy_start: string | null;
          sy_end: string | null;
        }>(
          client,
          `SELECT ta.id,
                  ta.school_year_id,
                  sy.start_date::text AS sy_start,
                  sy.end_date::text AS sy_end
             FROM public.teacher_assignments ta
             JOIN public.school_years sy ON sy.id = ta.school_year_id
            WHERE ta.id = $1::uuid
              AND ta.teacher_user_id = $2::uuid
              AND ta.is_active = true
            LIMIT 1`,
          [validated.teacherAssignmentId, profile.internalUserId]
        );

        if (!assignmentCheck) {
          return {
            success: false,
            message: "No tienes autorización para editar la planificación de esta sección.",
          };
        }

        const momentoCheck = await querySingleRow<{
          name: string;
          start_date: string | null;
          end_date: string | null;
        }>(
          client,
          `SELECT name, start_date::text AS start_date, end_date::text AS end_date
             FROM public.momentos
            WHERE id = $1::uuid
              AND school_year_id = $2::uuid
            LIMIT 1`,
          [validated.momentoId, assignmentCheck.school_year_id]
        );

        if (!momentoCheck) {
          return {
            success: false,
            message:
              "El momento pedagógico seleccionado no pertenece al año escolar de esta asignatura.",
          };
        }

        const syStart = assignmentCheck.sy_start?.slice(0, 10) ?? null;
        const mStart = momentoCheck.start_date?.slice(0, 10) ?? null;
        const syEnd = assignmentCheck.sy_end?.slice(0, 10) ?? null;
        const mEnd = momentoCheck.end_date?.slice(0, 10) ?? null;

        const minDate =
          syStart && mStart
            ? syStart > mStart
              ? syStart
              : mStart
            : (syStart ?? mStart);
        const maxDate =
          syEnd && mEnd ? (syEnd < mEnd ? syEnd : mEnd) : (syEnd ?? mEnd);

        for (const item of validated.items) {
          if (!item.scheduledDate) continue;
          if (
            (minDate && item.scheduledDate < minDate) ||
            (maxDate && item.scheduledDate > maxDate)
          ) {
            const rangeText =
              minDate && maxDate
                ? `del ${formatIsoToDdMmYyyy(minDate)} al ${formatIsoToDdMmYyyy(maxDate)}`
                : minDate
                  ? `a partir del ${formatIsoToDdMmYyyy(minDate)}`
                  : maxDate
                    ? `hasta el ${formatIsoToDdMmYyyy(maxDate)}`
                    : "del lapso vigente";
            return {
              success: false,
              message: `La fecha de "${item.title}" (${formatIsoToDdMmYyyy(item.scheduledDate)}) está fuera del rango permitido para ${momentoCheck.name} (${rangeText}).`,
            };
          }
        }

        const existingPlan = await querySingleRow<{ id: string; status: string }>(
          client,
          `SELECT id, status
             FROM public.evaluation_plans
            WHERE teacher_assignment_id = $1::uuid
              AND momento_id = $2::uuid
            LIMIT 1`,
          [validated.teacherAssignmentId, validated.momentoId]
        );

        if (existingPlan?.status === "locked") {
          return {
            success: false,
            message: "Este plan de evaluación se encuentra bloqueado para el lapso seleccionado.",
          };
        }

        let planId: string;
        if (existingPlan) {
          planId = existingPlan.id;
        } else {
          const inserted = await querySingleRow<{ id: string }>(
            client,
            `INSERT INTO public.evaluation_plans
               (teacher_assignment_id, momento_id, title, status, planning_ai_notes)
             VALUES ($1::uuid, $2::uuid, $3, 'draft', $4)
             RETURNING id`,
            [
              validated.teacherAssignmentId,
              validated.momentoId,
              validated.title,
              validated.planningAiNotes ?? null,
            ]
          );
          if (!inserted) {
            return { success: false, message: "Error al registrar la planificación." };
          }
          planId = inserted.id;
        }

        // Preservar los IDs de actividades existentes para no destruir calificaciones en cascada.
        const existingItemsRes = await client.query<{
          id: string;
          has_grades: boolean;
        }>(
          `SELECT ei.id,
                  EXISTS (
                    SELECT 1
                      FROM public.student_scores ss
                     WHERE ss.evaluation_item_id = ei.id
                       AND ss.deleted_at IS NULL
                  ) AS has_grades
             FROM public.evaluation_items ei
            WHERE ei.evaluation_plan_id = $1::uuid`,
          [planId]
        );

        const existingById = new Map(
          existingItemsRes.rows.map((r) => [r.id, r.has_grades])
        );
        const keepIds = new Set<string>();
        const toUpdate: Array<
          SaveEvaluationPlanInput["items"][number] & { id: string }
        > = [];
        const toInsert: SaveEvaluationPlanInput["items"][number][] = [];

        for (const item of validated.items) {
          if (item.id && existingById.has(item.id)) {
            keepIds.add(item.id);
            toUpdate.push({ ...item, id: item.id });
          } else {
            toInsert.push(item);
          }
        }

        const toDeleteIds: string[] = [];
        for (const [id, hasGrades] of existingById.entries()) {
          if (!keepIds.has(id)) {
            if (hasGrades) {
              return {
                success: false,
                message:
                  "No puedes eliminar una actividad evaluativa que ya tiene calificaciones registradas.",
              };
            }
            toDeleteIds.push(id);
          }
        }

        if (toDeleteIds.length > 0) {
          await client.query(
            `DELETE FROM public.evaluation_items
              WHERE evaluation_plan_id = $1::uuid
                AND id = ANY($2::uuid[])`,
            [planId, toDeleteIds]
          );
        }

        if (toUpdate.length > 0) {
          await client.query(
            `UPDATE public.evaluation_items AS ei
                SET title = v.title,
                    evaluation_type = v.evaluation_type,
                    weight_percent = v.weight_percent,
                    max_points = v.max_points,
                    scheduled_date = v.scheduled_date
               FROM unnest(
                 $2::uuid[],
                 $3::text[],
                 $4::text[],
                 $5::numeric[],
                 $6::numeric[],
                 $7::date[]
               ) AS v(id, title, evaluation_type, weight_percent, max_points, scheduled_date)
              WHERE ei.id = v.id
                AND ei.evaluation_plan_id = $1::uuid`,
            [
              planId,
              toUpdate.map((i) => i.id),
              toUpdate.map((i) => i.title),
              toUpdate.map((i) => i.evaluationType),
              toUpdate.map((i) => i.weightPercent),
              toUpdate.map((i) => i.maxPoints ?? 20),
              toUpdate.map((i) => i.scheduledDate || null),
            ]
          );
        }

        if (toInsert.length > 0) {
          await client.query(
            `INSERT INTO public.evaluation_items
               (evaluation_plan_id, title, evaluation_type, weight_percent, max_points, scheduled_date)
             SELECT $1::uuid, t.title, t.evaluation_type, t.weight_percent, t.max_points, t.scheduled_date
               FROM unnest(
                 $2::text[],
                 $3::text[],
                 $4::numeric[],
                 $5::numeric[],
                 $6::date[]
               ) AS t(title, evaluation_type, weight_percent, max_points, scheduled_date)`,
            [
              planId,
              toInsert.map((i) => i.title),
              toInsert.map((i) => i.evaluationType),
              toInsert.map((i) => i.weightPercent),
              toInsert.map((i) => i.maxPoints ?? 20),
              toInsert.map((i) => i.scheduledDate || null),
            ]
          );
        }

        // Actualizar título y publicar SOLO después de sincronizar las actividades (trigger valida 100 %).
        await client.query(
          `UPDATE public.evaluation_plans
              SET title = $1,
                  status = $2,
                  planning_ai_notes = $3,
                  updated_at = now()
            WHERE id = $4::uuid`,
          [
            validated.title,
            validated.status,
            validated.planningAiNotes ?? null,
            planId,
          ]
        );

        const refreshedItemsRes = await client.query<{
          id: string;
          title: string;
          evaluation_type: string;
          weight_percent: number;
          max_points: number;
          scheduled_date: string | null;
        }>(
          `SELECT id, title, evaluation_type, weight_percent, max_points, scheduled_date
             FROM public.evaluation_items
            WHERE evaluation_plan_id = $1::uuid
            ORDER BY created_at ASC`,
          [planId]
        );

        const persistedItems: EvaluationItemDto[] = refreshedItemsRes.rows.map((it) => ({
          id: it.id,
          title: it.title,
          evaluationType: it.evaluation_type as EvaluationType,
          weightPercent: Number(it.weight_percent),
          maxPoints: Number(it.max_points),
          scheduledDate: it.scheduled_date,
        }));

        const savedPlan: EvaluationPlanDto = {
          id: planId,
          teacherAssignmentId: validated.teacherAssignmentId,
          momentoId: validated.momentoId,
          title: validated.title,
          planningAiNotes: validated.planningAiNotes ?? null,
          status: validated.status,
          items: persistedItems,
          totalWeight: persistedItems.reduce((acc, it) => acc + it.weightPercent, 0),
        };

        return {
          success: true,
          message:
            validated.status === "published"
              ? "¡Plan de evaluación publicado oficialmente con el 100 % de ponderación!"
              : "Borrador de planificación guardado correctamente.",
          planId,
          plan: savedPlan,
        };
      }
    );

    if (result.success) {
      revalidatePath("/docente/planificacion");
      revalidatePath("/docente/notas");
    }

    return result;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return {
        success: false,
        message: err.issues[0]?.message ?? "Datos inválidos en el formulario.",
      };
    }
    devError("docente:save-plan", "Error guardando o publicando plan de evaluación", err);
    const pgCode =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    if (pgCode === "22023") {
      return {
        success: false,
        message: "Para publicar el plan oficial, las ponderaciones deben sumar exactamente 100 %.",
      };
    }
    if (pgCode === "42501") {
      return {
        success: false,
        message: "No cuentas con autorización vigente para modificar esta planificación.",
      };
    }
    return {
      success: false,
      message: "No se pudo guardar el plan en este momento. Intenta nuevamente.",
    };
  }
}

const saveAttendanceSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  sessionDate: isoDateSchema,
  blockLabel: z.string().trim().min(1).max(80).default("Bloque Regular"),
  recordedMode: z.enum(["online", "offline_pwa", "qr_scan"]).default("online"),
  records: z
    .array(
      z.object({
        enrollmentId: z.string().uuid(),
        status: z.enum(["present", "absent", "late", "justified"]),
        note: z.string().trim().max(300).nullable().optional(),
      })
    )
    .min(1, "Incluye al menos un estudiante en el pase de asistencia.")
    .max(200, "El lote de asistencia supera el límite máximo permitido."),
});

export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;

export async function saveAttendanceSessionAction(
  rawInput: SaveAttendanceInput
): Promise<{ success: boolean; message: string }> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio de base de datos no disponible." };
    }

    const validated = saveAttendanceSchema.parse(rawInput);

    const result = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignmentCheck = await querySingleRow<{ id: string }>(
          client,
          `SELECT id
             FROM public.teacher_assignments
            WHERE id = $1::uuid
              AND teacher_user_id = $2::uuid
            LIMIT 1`,
          [validated.teacherAssignmentId, profile.internalUserId]
        );

        if (!assignmentCheck) {
          return { success: false, message: "No tienes autorización sobre esta sección." };
        }

        const payloadRecords = validated.records.map((r) => ({
          enrollment_id: r.enrollmentId,
          status: r.status,
          note: r.note ?? null,
          client_mutation_id: crypto.randomUUID(),
        }));

        await callNeonRpcScalar(client, "siga_sync_attendance_batch", {
          p_teacher_assignment_id: validated.teacherAssignmentId,
          p_momento_id: validated.momentoId,
          p_session_date: validated.sessionDate,
          p_block_label: validated.blockLabel,
          p_recorded_mode: validated.recordedMode,
          p_records: JSON.stringify(payloadRecords),
        });

        return { success: true, message: "¡Asistencia de la sesión registrada con éxito!" };
      }
    );

    if (result.success) {
      revalidatePath("/docente/asistencia");
    }

    return result;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { success: false, message: err.issues[0]?.message ?? "Datos inválidos." };
    }
    return { success: false, message: "Error al registrar la asistencia." };
  }
}

const saveClassDiarySchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  entryDate: isoDateSchema,
  topicCovered: z
    .string()
    .trim()
    .min(3, "El tema dictado es obligatorio")
    .max(500, "El tema dictado no puede superar 500 caracteres"),
  classroomIncidents: z.string().trim().max(1500).nullable().optional(),
  deriveToOrientation: z.boolean().default(false),
});

export type SaveClassDiaryInput = z.infer<typeof saveClassDiarySchema>;

const getSectionAttendanceArgsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
});

export async function getDocenteSectionAttendanceContextAction(
  teacherAssignmentId: string
): Promise<{
  success: boolean;
  students: SectionStudentItem[];
  diary: ClassDiaryEntryDto[];
}> {
  const parsed = getSectionAttendanceArgsSchema.safeParse({ teacherAssignmentId });
  if (!parsed.success) {
    return { success: false, students: [], diary: [] };
  }

  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok || !isNeonDatabaseConfigured()) {
      return { success: false, students: [], diary: [] };
    }

    const isAdminRole =
      profile.primaryRole === "direccion" ||
      profile.primaryRole === "subdirector_academico";

    const data = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySectionAttendanceContextOnClient(
          client,
          profile.internalUserId,
          parsed.data.teacherAssignmentId,
          isAdminRole
        )
    );

    if (!data) {
      return { success: false, students: [], diary: [] };
    }

    return { success: true, students: data.students, diary: data.diary };
  } catch (err) {
    devError("docente:attendance-context", "Error cargando nómina y diario de sección", err);
    return { success: false, students: [], diary: [] };
  }
}

const verifyCarnetQrSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  token: z.string().trim().min(10, "Código QR inválido o incompleto.").max(1200),
});

export async function verifyStudentCarnetQrAction(rawInput: {
  teacherAssignmentId: string;
  token: string;
}): Promise<{
  success: boolean;
  message: string;
  enrollmentId?: string;
  studentName?: string;
}> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio de base de datos no disponible." };
    }

    const validated = verifyCarnetQrSchema.parse(rawInput);

    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignRow = await querySingleRow<{ id: string; section_id: string }>(
          client,
          `SELECT id, section_id
             FROM public.teacher_assignments
            WHERE id = $1::uuid
              AND teacher_user_id = $2::uuid
              AND is_active = true
            LIMIT 1`,
          [validated.teacherAssignmentId, profile.internalUserId]
        );
        if (!assignRow) {
          return {
            success: false,
            message: "No tienes autorización para pasar asistencia en esta sección.",
          };
        }

        const qrResult = await callNeonRpcScalar<{
          valid?: boolean;
          status?: string;
          student?: {
            id?: string;
            full_name?: string;
          };
        }>(client, "siga_verificar_token_carnet", {
          p_token: validated.token,
        });

        if (!qrResult?.valid || !qrResult.student?.id) {
          const reasonMap: Record<string, string> = {
            expired: "El código QR del carnet expiró. Pide al estudiante actualizar su carnet digital.",
            invalid_signature: "La firma del carnet digital no es válida.",
            user_inactive: "El carnet corresponde a una cuenta inactiva o sin verificación institucional.",
            invalid_format: "El código escaneado no corresponde a un Carnet Digital S.I.G.A.",
          };
          return {
            success: false,
            message:
              reasonMap[qrResult?.status ?? ""] ??
              "No se pudo validar el Carnet Digital QR.",
          };
        }

        const enrollmentRow = await querySingleRow<{ id: string }>(
          client,
          `SELECT id
             FROM public.enrollments
            WHERE section_id = $1::uuid
              AND student_user_id = $2::uuid
              AND enrollment_status = 'active'
              AND deleted_at IS NULL
            LIMIT 1`,
          [assignRow.section_id, qrResult.student.id]
        );

        if (!enrollmentRow) {
          return {
            success: false,
            message: `${qrResult.student.full_name ?? "El estudiante"} no pertenece a la sección seleccionada.`,
          };
        }

        return {
          success: true,
          message: `Asistencia verificada por QR: ${qrResult.student.full_name ?? "Estudiante"}.`,
          enrollmentId: enrollmentRow.id,
          studentName: qrResult.student.full_name,
        };
      }
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { success: false, message: err.issues[0]?.message ?? "Código QR inválido." };
    }
    devError("docente:verify-carnet-qr", "Error verificando carnet QR en asistencia", err);
    return {
      success: false,
      message: "No se pudo validar el código QR en este momento.",
    };
  }
}

export async function saveClassDiaryAction(
  rawInput: SaveClassDiaryInput
): Promise<{ success: boolean; message: string; entry?: ClassDiaryEntryDto }> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio no disponible." };
    }

    const validated = saveClassDiarySchema.parse(rawInput);

    const insertedEntry = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignmentCheck = await querySingleRow<{ id: string }>(
          client,
          `SELECT id
             FROM public.teacher_assignments
            WHERE id = $1::uuid
              AND teacher_user_id = $2::uuid
              AND is_active = true
            LIMIT 1`,
          [validated.teacherAssignmentId, profile.internalUserId]
        );
        if (!assignmentCheck) {
          return null;
        }

        const row = await querySingleRow<{
          id: string;
          teacher_assignment_id: string;
          entry_date: string;
          topic_covered: string;
          classroom_incidents: string | null;
          derive_to_orientation: boolean;
          created_at: string;
        }>(
          client,
          `INSERT INTO public.class_diary_entries
             (teacher_assignment_id, entry_date, topic_covered, classroom_incidents, derive_to_orientation, author_user_id)
           VALUES ($1::uuid, $2::date, $3, $4, $5, $6::uuid)
           RETURNING id, teacher_assignment_id, entry_date, topic_covered, classroom_incidents, derive_to_orientation, created_at`,
          [
            validated.teacherAssignmentId,
            validated.entryDate,
            validated.topicCovered,
            validated.classroomIncidents ?? null,
            validated.deriveToOrientation,
            profile.internalUserId,
          ]
        );
        return row;
      }
    );

    if (!insertedEntry) {
      return {
        success: false,
        message: "No tienes autorización para registrar el diario de esta sección.",
      };
    }

    revalidatePath("/docente/asistencia");
    revalidatePath("/docente");

    return {
      success: true,
      message: validated.deriveToOrientation
        ? "Diario guardado y caso derivado confidencialmente a Orientación y Bienestar."
        : "Anotación del diario de clases registrada exitosamente.",
      entry: {
        id: insertedEntry.id,
        teacherAssignmentId: insertedEntry.teacher_assignment_id,
        entryDate: insertedEntry.entry_date,
        topicCovered: insertedEntry.topic_covered,
        classroomIncidents: insertedEntry.classroom_incidents,
        deriveToOrientation: insertedEntry.derive_to_orientation,
        createdAt: insertedEntry.created_at,
      },
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { success: false, message: err.issues[0]?.message ?? "Datos inválidos." };
    }
    devError("docente:save-diary", "Error guardando diario de clases", err);
    return { success: false, message: "Error inesperado al guardar el diario." };
  }
}

const reportTeacherAbsenceSchema = z.object({
  absenceDate: isoDateSchema,
  reasonCategory: z.enum(["medical", "personal", "institutional"]),
  observation: z.string().trim().max(1000).nullable().optional(),
  affectedBlocks: z
    .array(z.string().trim().min(1).max(60))
    .min(1, "Indica al menos un bloque horario afectado")
    .max(12, "Máximo 12 bloques horarios afectados"),
});

export type ReportTeacherAbsenceInput = z.infer<typeof reportTeacherAbsenceSchema>;

export async function reportTeacherAbsenceAction(
  rawInput: ReportTeacherAbsenceInput
): Promise<{ success: boolean; message: string; absence?: TeacherAbsenceDto }> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio no disponible." };
    }

    const validated = reportTeacherAbsenceSchema.parse(rawInput);

    const inserted = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{
          id: string;
          absence_date: string;
          reason_category: string;
          observation: string | null;
          affected_blocks: unknown;
          status: string;
          created_at: string;
        }>(
          client,
          `INSERT INTO public.teacher_absences
             (teacher_user_id, absence_date, reason_category, observation, affected_blocks, status)
           VALUES ($1::uuid, $2::date, $3, $4, $5::jsonb, 'reported')
           RETURNING id, absence_date, reason_category, observation, affected_blocks, status, created_at`,
          [
            profile.internalUserId,
            validated.absenceDate,
            validated.reasonCategory,
            validated.observation ?? null,
            JSON.stringify(validated.affectedBlocks),
          ]
        )
    );

    revalidatePath("/docente/asistencia");

    return {
      success: true,
      message: "Aviso de inasistencia enviado formalmente a Coordinación y Dirección.",
      absence: inserted
        ? {
            id: inserted.id,
            absenceDate: inserted.absence_date,
            reasonCategory: inserted.reason_category as TeacherAbsenceDto["reasonCategory"],
            observation: inserted.observation,
            affectedBlocks: Array.isArray(inserted.affected_blocks)
              ? (inserted.affected_blocks as string[])
              : validated.affectedBlocks,
            status: inserted.status as TeacherAbsenceDto["status"],
            createdAt: inserted.created_at,
          }
        : undefined,
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { success: false, message: err.issues[0]?.message ?? "Datos inválidos." };
    }
    devError("docente:report-absence", "Error enviando aviso de inasistencia", err);
    return { success: false, message: "Error al enviar el aviso de inasistencia." };
  }
}

/* ============================================================================
 * MÓDULO 2.6: RESERVAS DE EQUIPOS AUDIOVISUALES (LOCK TRANSACCIONAL + GIST)
 * ========================================================================== */

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const reserveAudiovisualSchema = z
  .object({
    resourceId: z.string().uuid("Selecciona un equipo audiovisual válido."),
    reservedDate: isoDateSchema,
    blockStart: z.string().trim().regex(TIME_HHMM_REGEX, "Hora de inicio inválida."),
    blockEnd: z.string().trim().regex(TIME_HHMM_REGEX, "Hora de fin inválida."),
    purpose: z
      .string()
      .trim()
      .min(5, "Describe brevemente la actividad o sección para la reserva.")
      .max(300, "El propósito no puede superar 300 caracteres."),
  })
  .refine((data) => data.blockEnd > data.blockStart, {
    message: "La hora de finalización debe ser posterior a la hora de inicio.",
    path: ["blockEnd"],
  });

export type ReserveAudiovisualInput = z.infer<typeof reserveAudiovisualSchema>;

export async function reserveAudiovisualAction(
  rawInput: ReserveAudiovisualInput
): Promise<{ success: boolean; message: string; reservationId?: string }> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio de base de datos no disponible." };
    }

    const validated = reserveAudiovisualSchema.parse(rawInput);

    const res = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const resourceRow = await querySingleRow<{
          id: string;
          condition_status: string;
        }>(
          client,
          `SELECT id, condition_status
             FROM public.audiovisual_resources
            WHERE id = $1::uuid
            LIMIT 1`,
          [validated.resourceId]
        );

        if (!resourceRow) {
          return { success: false, message: "El equipo seleccionado no se encuentra disponible." };
        }
        if (resourceRow.condition_status !== "available") {
          return {
            success: false,
            message: "Este equipo no está operativo para reservas en este momento.",
          };
        }

        const rpc = await callNeonRpcScalar<{
          success?: boolean;
          reservation_id?: string;
        }>(client, "siga_reservar_audiovisual", {
          p_resource_id: validated.resourceId,
          p_reserved_date: validated.reservedDate,
          p_block_start: `${validated.blockStart}:00`,
          p_block_end: `${validated.blockEnd}:00`,
          p_purpose: validated.purpose,
        });

        return {
          success: true,
          message: "Reserva audiovisual confirmada para el bloque horario seleccionado.",
          reservationId: rpc?.reservation_id,
        };
      }
    );

    if (res.success) {
      revalidatePath("/docente/audiovisual");
      revalidatePath("/docente");
    }

    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { success: false, message: err.issues[0]?.message ?? "Revisa los datos de la reserva." };
    }
    const pgCode =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    if (pgCode === "23P01") {
      return {
        success: false,
        message:
          "Ese equipo ya está reservado en ese rango horario. Elige otro horario u otro recurso disponible.",
      };
    }
    if (pgCode === "42501") {
      return {
        success: false,
        message: "Tu rol actual no cuenta con permiso para reservar equipos audiovisuales.",
      };
    }
    devError("docente:reserve-audiovisual", "Error reservando equipo audiovisual", err);
    return {
      success: false,
      message: "No se pudo registrar la reserva audiovisual. Intenta nuevamente.",
    };
  }
}

const cancelReservationSchema = z.object({
  reservationId: z.string().uuid(),
});

export async function cancelAudiovisualReservationAction(rawInput: {
  reservationId: string;
}): Promise<{ success: boolean; message: string }> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio no disponible." };
    }

    const validated = cancelReservationSchema.parse(rawInput);
    const isAdmin =
      profile.primaryRole === "direccion" ||
      profile.primaryRole === "subdirector_academico";

    const canCancel = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const row = await querySingleRow<{
          id: string;
          teacher_user_id: string;
          status: string;
        }>(
          client,
          `SELECT id, teacher_user_id, status
             FROM public.audiovisual_reservations
            WHERE id = $1::uuid
              AND deleted_at IS NULL
            LIMIT 1`,
          [validated.reservationId]
        );

        if (!row) {
          return { ok: false as const, message: "Reserva no encontrada." };
        }
        if (!isAdmin && row.teacher_user_id !== profile.internalUserId) {
          return {
            ok: false as const,
            message: "Solo puedes cancelar tus propias reservas audiovisuales.",
          };
        }
        if (row.status !== "reserved") {
          return {
            ok: false as const,
            message: "Solo pueden cancelarse reservas que aún no hayan sido retiradas o cerradas.",
          };
        }
        return { ok: true as const };
      }
    );

    if (!canCancel.ok) {
      return { success: false, message: canCancel.message };
    }

    await withServiceDb((client) =>
      client.query(
        `UPDATE public.audiovisual_reservations
            SET status = 'cancelled'
          WHERE id = $1::uuid
            AND status = 'reserved'`,
        [validated.reservationId]
      )
    );

    revalidatePath("/docente/audiovisual");
    revalidatePath("/docente");

    return {
      success: true,
      message: "Reserva audiovisual cancelada correctamente.",
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { success: false, message: "Identificador de reserva inválido." };
    }
    devError("docente:cancel-audiovisual", "Error cancelando reserva audiovisual", err);
    return {
      success: false,
      message: "No se pudo cancelar la reserva en este momento.",
    };
  }
}

/* ============================================================================
 * MÓDULO 2.3 y 2.5: PLANILLA OFICIAL DE CALIFICACIONES, OBSERVACIONES Y CIERRE
 * ========================================================================== */

const getGradebookArgsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
});

export async function getGradebookMatrixAction(
  teacherAssignmentId: string,
  momentoId: string
): Promise<GradebookMatrixDto | null> {
  const parsed = getGradebookArgsSchema.safeParse({
    teacherAssignmentId,
    momentoId,
  });
  if (!parsed.success) return null;

  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok || !isNeonDatabaseConfigured()) return null;

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        queryGradebookMatrixOnClient(
          client,
          profile,
          parsed.data.teacherAssignmentId,
          parsed.data.momentoId
        )
    );
  } catch (err) {
    console.warn("Aviso al cargar matriz de calificaciones:", err);
    return null;
  }
}

const scoreMutationItemSchema = z
  .object({
    enrollmentId: z.string().uuid(),
    evaluationItemId: z.string().uuid(),
    numericScore: z.number().min(1).max(20).nullable(),
    literalGrade: z.enum(["A", "B", "C", "D", "E"]).nullable(),
    reason: z.string().trim().max(240).nullable().optional(),
  })
  .refine(
    (item) => item.numericScore !== null || item.literalGrade !== null,
    "Cada calificación debe indicar un puntaje numérico (1–20) o literal (A–E)."
  );

const registerScoresBatchSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  scores: z
    .array(scoreMutationItemSchema)
    .min(1, "No hay calificaciones modificadas para guardar.")
    .max(300, "El lote supera el límite permitido por guardado."),
});

export type RegisterScoresBatchInput = z.infer<typeof registerScoresBatchSchema>;

function mapSafeScoreErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const raw = String((err as { message?: unknown }).message ?? "");
    if (raw.includes("ventana de carga de notas")) {
      return "La ventana de carga de notas para este momento pedagógico está cerrada.";
    }
    if (raw.includes("Calificación fuera de rango")) {
      return "Una calificación está fuera de la escala reglamentaria MPPE (1–20).";
    }
    if (raw.includes("Literal fuera de rango")) {
      return "Un literal está fuera de la escala reglamentaria (A–E).";
    }
    if (raw.includes("No autorizado")) {
      return "No cuentas con autorización para calificar esta sección.";
    }
    if (raw.includes("matrícula indicada no pertenece")) {
      return "Uno de los estudiantes no pertenece a la sección seleccionada.";
    }
  }
  return "No se pudieron guardar las calificaciones. Verifica que el lapso esté abierto e intenta nuevamente.";
}

export async function registerScoresBatchAction(
  rawInput: RegisterScoresBatchInput
): Promise<{
  success: boolean;
  message: string;
  savedCount?: number;
  gradebook?: GradebookMatrixDto | null;
}> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio de base de datos no disponible." };
    }

    const validated = registerScoresBatchSchema.parse(rawInput);
    const isAdminRole = profile.primaryRole === "direccion";

    const result = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignRow = await querySingleRow<{
          id: string;
          curriculum_subject_id: string;
        }>(
          client,
          `SELECT id, curriculum_subject_id
             FROM public.teacher_assignments
            WHERE id = $1::uuid
              AND is_active = true
              AND ($2::boolean = true OR teacher_user_id = $3::uuid)
            LIMIT 1`,
          [validated.teacherAssignmentId, isAdminRole, profile.internalUserId]
        );

        if (!assignRow) {
          return {
            success: false,
            message: "No tienes autorización para calificar esta asignatura.",
          };
        }

        const enrollmentIds = Array.from(
          new Set(validated.scores.map((s) => s.enrollmentId))
        );
        const itemIds = Array.from(
          new Set(validated.scores.map((s) => s.evaluationItemId))
        );

        // Validar que todas las actividades pertenecen al plan de esta asignación y momento
        const validItemsRes = await client.query<{ id: string }>(
          `SELECT ei.id
             FROM public.evaluation_items ei
             JOIN public.evaluation_plans ep ON ep.id = ei.evaluation_plan_id
            WHERE ep.teacher_assignment_id = $1::uuid
              AND ep.momento_id = $2::uuid
              AND ei.id = ANY($3::uuid[])`,
          [validated.teacherAssignmentId, validated.momentoId, itemIds]
        );
        const validItemSet = new Set(validItemsRes.rows.map((r) => r.id));
        if (validItemSet.size !== itemIds.length) {
          return {
            success: false,
            message: "Algunas actividades no corresponden a esta planificación.",
          };
        }

        // Respetar bloqueo individual de actas cerradas salvo reapertura o Dirección
        if (!isAdminRole) {
          const lockedRes = await client.query<{
            enrollment_id: string;
            is_locked: boolean;
            reopened_until: string | null;
          }>(
            `SELECT enrollment_id, is_locked, reopened_until
               FROM public.moment_final_grades
              WHERE enrollment_id = ANY($1::uuid[])
                AND curriculum_subject_id = $2::uuid
                AND momento_id = $3::uuid`,
            [enrollmentIds, assignRow.curriculum_subject_id, validated.momentoId]
          );

          const nowMs = Date.now();
          for (const row of lockedRes.rows) {
            const isReopened =
              row.reopened_until !== null && Date.parse(row.reopened_until) > nowMs;
            if (row.is_locked && !isReopened) {
              return {
                success: false,
                message:
                  "Las actas definitivas de esta sección ya están cerradas. Solicita reapertura a Control de Estudios si requieres corregir.",
              };
            }
          }
        }

        for (const item of validated.scores) {
          await callNeonRpcScalar(client, "siga_registrar_nota", {
            p_evaluation_item_id: item.evaluationItemId,
            p_enrollment_id: item.enrollmentId,
            p_numeric_score: item.numericScore,
            p_literal_grade: item.literalGrade,
            p_source: "manual",
            p_reason: item.reason ?? null,
          });
        }

        const updatedGradebook = await queryGradebookMatrixOnClient(
          client,
          profile,
          validated.teacherAssignmentId,
          validated.momentoId
        );

        return {
          success: true,
          message: `Se guardaron ${validated.scores.length} calificación(es) y se actualizó el promedio ponderado MPPE.`,
          savedCount: validated.scores.length,
          gradebook: updatedGradebook,
        };
      }
    );

    if (result.success) {
      revalidatePath("/docente/notas");
    }

    return result;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return {
        success: false,
        message: err.issues[0]?.message ?? "Revisa los puntajes ingresados.",
      };
    }
    return {
      success: false,
      message: mapSafeScoreErrorMessage(err),
    };
  }
}

const observationItemSchema = z.object({
  enrollmentId: z.string().uuid(),
  qualitativeObservation: z
    .string()
    .trim()
    .min(5, "Cada observación debe tener al menos 5 caracteres.")
    .max(1200, "La observación no puede superar 1.200 caracteres."),
});

const saveQualitativeObservationsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  observations: z.array(observationItemSchema).min(1).max(120),
});

export type SaveQualitativeObservationsInput = z.infer<
  typeof saveQualitativeObservationsSchema
>;

export async function saveQualitativeObservationsAction(
  rawInput: SaveQualitativeObservationsInput
): Promise<{
  success: boolean;
  message: string;
  gradebook?: GradebookMatrixDto | null;
}> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio de base de datos no disponible." };
    }

    const validated = saveQualitativeObservationsSchema.parse(rawInput);
    const isAdminRole = profile.primaryRole === "direccion";

    const authCheck = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignRow = await querySingleRow<{
          id: string;
          section_id: string;
          school_year_id: string;
          curriculum_subject_id: string;
        }>(
          client,
          `SELECT id, section_id, school_year_id, curriculum_subject_id
             FROM public.teacher_assignments
            WHERE id = $1::uuid
              AND is_active = true
              AND ($2::boolean = true OR teacher_user_id = $3::uuid)
            LIMIT 1`,
          [validated.teacherAssignmentId, isAdminRole, profile.internalUserId]
        );
        if (!assignRow) {
          return { ok: false as const, message: "No tienes autorización sobre esta sección." };
        }

        const momentRow = await querySingleRow<{
          status: string;
          grade_entry_open_at: string | null;
          grade_entry_close_at: string | null;
        }>(
          client,
          `SELECT status, grade_entry_open_at, grade_entry_close_at
             FROM public.momentos
            WHERE id = $1::uuid AND school_year_id = $2::uuid
            LIMIT 1`,
          [validated.momentoId, assignRow.school_year_id]
        );
        if (!momentRow) {
          return { ok: false as const, message: "Momento pedagógico no encontrado." };
        }

        const enrollmentIds = validated.observations.map((o) => o.enrollmentId);
        const validEnrollmentsRes = await client.query<{ id: string }>(
          `SELECT id
             FROM public.enrollments
            WHERE section_id = $1::uuid
              AND school_year_id = $2::uuid
              AND deleted_at IS NULL
              AND id = ANY($3::uuid[])`,
          [assignRow.section_id, assignRow.school_year_id, enrollmentIds]
        );
        if (validEnrollmentsRes.rows.length !== enrollmentIds.length) {
          return {
            ok: false as const,
            message: "Uno o más estudiantes no pertenecen a la sección seleccionada.",
          };
        }

        const fgRes = await client.query<{
          id: string;
          enrollment_id: string;
          qualitative_observation: string | null;
          is_locked: boolean;
          reopened_until: string | null;
        }>(
          `SELECT id, enrollment_id, qualitative_observation, is_locked, reopened_until
             FROM public.moment_final_grades
            WHERE enrollment_id = ANY($1::uuid[])
              AND curriculum_subject_id = $2::uuid
              AND momento_id = $3::uuid`,
          [enrollmentIds, assignRow.curriculum_subject_id, validated.momentoId]
        );
        const fgByEnrollment = new Map(fgRes.rows.map((r) => [r.enrollment_id, r]));

        const nowMs = Date.now();
        const openAtMs = momentRow.grade_entry_open_at
          ? Date.parse(momentRow.grade_entry_open_at)
          : null;
        const closeAtMs = momentRow.grade_entry_close_at
          ? Date.parse(momentRow.grade_entry_close_at)
          : null;
        const isMomentOpen =
          momentRow.status === "open" &&
          (openAtMs === null || nowMs >= openAtMs) &&
          (closeAtMs === null || nowMs <= closeAtMs);

        if (!isAdminRole) {
          for (const obs of validated.observations) {
            const fg = fgByEnrollment.get(obs.enrollmentId);
            const isReopened =
              fg?.reopened_until != null && Date.parse(fg.reopened_until) > nowMs;
            if (fg?.is_locked && !isReopened) {
              return {
                ok: false as const,
                message: "El acta definitiva de este lapso ya está cerrada.",
              };
            }
            if (!isMomentOpen && !isReopened) {
              return {
                ok: false as const,
                message:
                  "La ventana de edición de este momento pedagógico se encuentra cerrada.",
              };
            }
          }
        }

        return {
          ok: true as const,
          curriculumSubjectId: assignRow.curriculum_subject_id,
          fgByEnrollment,
        };
      }
    );

    if (!authCheck.ok) {
      return { success: false, message: authCheck.message };
    }

    await withServiceDb(async (client) => {
      for (const item of validated.observations) {
        const prev = authCheck.fgByEnrollment.get(item.enrollmentId);
        const upserted = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.moment_final_grades
             (enrollment_id, curriculum_subject_id, momento_id, qualitative_observation, approved_by)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid)
           ON CONFLICT (enrollment_id, curriculum_subject_id, momento_id)
           DO UPDATE SET
             qualitative_observation = EXCLUDED.qualitative_observation,
             approved_by = EXCLUDED.approved_by,
             updated_at = now()
           RETURNING id`,
          [
            item.enrollmentId,
            authCheck.curriculumSubjectId,
            validated.momentoId,
            item.qualitativeObservation,
            profile.internalUserId,
          ]
        );

        if (upserted) {
          await client.query(
            `INSERT INTO public.grade_audit_logs
               (target_table, target_record_id, enrollment_id, actor_user_id, action, previous_value, new_value, reason)
             VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5, $6::jsonb, $7::jsonb, $8)`,
            [
              "moment_final_grades",
              upserted.id,
              item.enrollmentId,
              profile.internalUserId,
              prev ? "update" : "insert",
              prev
                ? JSON.stringify({ qualitative_observation: prev.qualitative_observation })
                : null,
              JSON.stringify({ qualitative_observation: item.qualitativeObservation }),
              "Aprobación de observación cualitativa docente",
            ]
          );
        }
      }
    });

    const refreshed = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        queryGradebookMatrixOnClient(
          client,
          profile,
          validated.teacherAssignmentId,
          validated.momentoId
        )
    );

    revalidatePath("/docente/notas");

    return {
      success: true,
      message: `Se guardaron ${validated.observations.length} observación(es) cualitativa(s) para el boletín.`,
      gradebook: refreshed,
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      return {
        success: false,
        message: err.issues[0]?.message ?? "Revisa las observaciones ingresadas.",
      };
    }
    return {
      success: false,
      message: "No se pudieron guardar las observaciones cualitativas.",
    };
  }
}

const lockMomentSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
});

export async function lockAssignmentMomentGradesAction(
  rawInput: z.infer<typeof lockMomentSchema>
): Promise<{
  success: boolean;
  message: string;
  gradebook?: GradebookMatrixDto | null;
}> {
  try {
    const profile = await getAuthenticatedDashboardContext();
    const auth = assertAuthorizedRole(profile, ALLOWED_DOCENTE_ROLES, {
      requireVerifiedWorkspace: true,
    });
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    if (!isNeonDatabaseConfigured()) {
      return { success: false, message: "Servicio de base de datos no disponible." };
    }

    const validated = lockMomentSchema.parse(rawInput);
    const isAdminRole = profile.primaryRole === "direccion";

    const check = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignRow = await querySingleRow<{
          id: string;
          section_id: string;
          school_year_id: string;
          curriculum_subject_id: string;
        }>(
          client,
          `SELECT id, section_id, school_year_id, curriculum_subject_id
             FROM public.teacher_assignments
            WHERE id = $1::uuid
              AND is_active = true
              AND ($2::boolean = true OR teacher_user_id = $3::uuid)
            LIMIT 1`,
          [validated.teacherAssignmentId, isAdminRole, profile.internalUserId]
        );
        if (!assignRow) {
          return { ok: false as const, message: "No tienes autorización sobre esta sección." };
        }

        const planRow = await querySingleRow<{ id: string; status: string }>(
          client,
          `SELECT id, status
             FROM public.evaluation_plans
            WHERE teacher_assignment_id = $1::uuid
              AND momento_id = $2::uuid
            LIMIT 1`,
          [validated.teacherAssignmentId, validated.momentoId]
        );
        if (!planRow || planRow.status === "draft") {
          return {
            ok: false as const,
            message:
              "Debes publicar primero el Plan de Evaluación al 100 % antes de cerrar el momento pedagógico.",
          };
        }

        const enrollmentsRes = await client.query<{ id: string }>(
          `SELECT id
             FROM public.enrollments
            WHERE section_id = $1::uuid
              AND school_year_id = $2::uuid
              AND enrollment_status = 'active'
              AND deleted_at IS NULL`,
          [assignRow.section_id, assignRow.school_year_id]
        );

        return {
          ok: true as const,
          planId: planRow.id,
          planStatus: planRow.status,
          curriculumSubjectId: assignRow.curriculum_subject_id,
          enrollmentIds: enrollmentsRes.rows.map((r) => r.id),
        };
      }
    );

    if (!check.ok) {
      return { success: false, message: check.message };
    }

    await withServiceDb(async (client) => {
      if (check.planStatus === "published") {
        await client.query(
          `UPDATE public.evaluation_plans
              SET status = 'locked', updated_at = now()
            WHERE id = $1::uuid`,
          [check.planId]
        );
      }

      if (check.enrollmentIds.length > 0) {
        const lockedRows = await client.query<{
          id: string;
          enrollment_id: string;
        }>(
          `UPDATE public.moment_final_grades
              SET is_locked = true,
                  approved_by = $4::uuid,
                  updated_at = now()
            WHERE enrollment_id = ANY($1::uuid[])
              AND curriculum_subject_id = $2::uuid
              AND momento_id = $3::uuid
              AND is_locked = false
            RETURNING id, enrollment_id`,
          [
            check.enrollmentIds,
            check.curriculumSubjectId,
            validated.momentoId,
            profile.internalUserId,
          ]
        );

        for (const row of lockedRows.rows) {
          await client.query(
            `INSERT INTO public.grade_audit_logs
               (target_table, target_record_id, enrollment_id, actor_user_id, action, previous_value, new_value, reason)
             VALUES ($1, $2::uuid, $3::uuid, $4::uuid, 'lock_moment', $5::jsonb, $6::jsonb, $7)`,
            [
              "moment_final_grades",
              row.id,
              row.enrollment_id,
              profile.internalUserId,
              JSON.stringify({ is_locked: false }),
              JSON.stringify({ is_locked: true }),
              "Cierre de momento pedagógico confirmado por el docente",
            ]
          );
        }
      }
    });

    const refreshed = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        queryGradebookMatrixOnClient(
          client,
          profile,
          validated.teacherAssignmentId,
          validated.momentoId
        )
    );

    revalidatePath("/docente/notas");
    revalidatePath("/docente/planificacion");

    return {
      success: true,
      message:
        "¡Momento pedagógico cerrado oficialmente! Las calificaciones quedaron bloqueadas y auditadas.",
      gradebook: refreshed,
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      return {
        success: false,
        message: err.issues[0]?.message ?? "Solicitud de cierre inválida.",
      };
    }
    return {
      success: false,
      message: "No se pudo confirmar el cierre del momento pedagógico.",
    };
  }
}
