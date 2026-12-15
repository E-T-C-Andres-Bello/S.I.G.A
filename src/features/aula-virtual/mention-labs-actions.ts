"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LAB_TOOL_TYPES } from "@/features/menciones/coordinacion-schemas";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";

type LabActionResult<T = undefined> = T extends undefined
  ? { ok: true; message?: string } | { ok: false; error: string }
  : { ok: true; data: T; message?: string } | { ok: false; error: string };

const createLabScenarioSchema = z.object({
  slug: z.enum(["telematica", "aduanas", "turismo"]),
  mencionId: z.string().uuid(),
  gradeYear: z.number().int().min(1).max(6),
  toolType: z.enum(LAB_TOOL_TYPES),
  title: z.string().trim().min(4).max(160),
  instructions: z.string().trim().min(10).max(3000),
  isBaseCatalog: z.boolean().default(false),
  evaluationItemId: z.string().uuid().nullable().optional(),
});

const deleteLabScenarioSchema = z.object({
  slug: z.enum(["telematica", "aduanas", "turismo"]),
  scenarioId: z.string().uuid(),
});

const submitLabWorkSchema = z.object({
  slug: z.enum(["telematica", "aduanas", "turismo"]),
  scenarioId: z.string().uuid(),
  answerText: z.string().trim().min(5).max(5000),
  toolNotes: z.string().trim().max(1500).optional(),
});

const evaluateLabSubmissionSchema = z.object({
  slug: z.enum(["telematica", "aduanas", "turismo"]),
  submissionId: z.string().uuid(),
  enrollmentId: z.string().uuid(),
  teacherScore: z.number().min(0).max(20),
  feedback: z.string().trim().max(1500).optional(),
  evaluationItemId: z.string().uuid().nullable().optional(),
});

const STAFF_ROLES = [
  "docente",
  "coordinador_mencion",
  "subdirector_tecnico",
  "subdirector_academico",
  "direccion",
] as const;

export async function createMentionLabScenarioAction(
  input: z.infer<typeof createLabScenarioSchema>
): Promise<LabActionResult<{ id: string }>> {
  const parsed = createLabScenarioSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) return { ok: false, error: "Sesión institucional requerida." };

  const authCheck = assertAuthorizedRole(resolved.profile, [...STAFF_ROLES], {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, error: "Sin permisos para crear escenarios técnicos." };
  }

  try {
    const row = await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.mention_lab_scenarios (
             mencion_id, grade_year, tool_type, title, instructions, is_base_catalog, created_by, evaluation_item_id
           )
           VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::uuid, $8::uuid)
           RETURNING id`,
          [
            parsed.data.mencionId,
            parsed.data.gradeYear,
            parsed.data.toolType,
            parsed.data.title,
            parsed.data.instructions,
            parsed.data.isBaseCatalog,
            resolved.profile.internalUserId,
            parsed.data.evaluationItemId ?? null,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo crear el escenario." };
    revalidatePath(`/aula-virtual/${parsed.data.slug}`);
    return {
      ok: true,
      data: { id: row.id },
      message: "Escenario práctico publicado en el laboratorio.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo crear el escenario.",
    };
  }
}

export async function deleteMentionLabScenarioAction(
  input: z.infer<typeof deleteLabScenarioSchema>
): Promise<LabActionResult> {
  const parsed = deleteLabScenarioSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) return { ok: false, error: "Sesión institucional requerida." };

  const authCheck = assertAuthorizedRole(resolved.profile, [...STAFF_ROLES], {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, error: "Sin permisos para eliminar escenarios." };
  }

  try {
    await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
      (client) =>
        client.query(
          `DELETE FROM public.mention_lab_scenarios WHERE id = $1::uuid`,
          [parsed.data.scenarioId]
        )
    );
    revalidatePath(`/aula-virtual/${parsed.data.slug}`);
    return { ok: true, message: "Escenario eliminado." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se puede eliminar un escenario con entregas registradas.",
    };
  }
}

export async function submitMentionLabAttemptAction(
  input: z.infer<typeof submitLabWorkSchema>
): Promise<LabActionResult<{ id: string }>> {
  const parsed = submitLabWorkSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Práctica inválida." };
  }
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) return { ok: false, error: "Sesión institucional requerida." };

  const authCheck = assertAuthorizedRole(resolved.profile, ["estudiante"], {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, error: "Requiere matrícula estudiantil verificada." };
  }

  try {
    const row = await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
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
          [resolved.profile.internalUserId]
        );
        if (!enr) throw new Error("No tienes matrícula activa.");

        return querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.mention_lab_submissions (
             scenario_id, enrollment_id, submission_payload
           )
           VALUES ($1::uuid, $2::uuid, $3::jsonb)
           RETURNING id`,
          [
            parsed.data.scenarioId,
            enr.id,
            JSON.stringify({
              answer: parsed.data.answerText,
              notes: parsed.data.toolNotes ?? "",
            }),
          ]
        );
      }
    );
    if (!row) return { ok: false, error: "No se pudo registrar la práctica." };
    revalidatePath(`/aula-virtual/${parsed.data.slug}`);
    return {
      ok: true,
      data: { id: row.id },
      message: "Ejecución práctica enviada para revisión docente.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo registrar tu práctica.",
    };
  }
}

export async function evaluateMentionLabSubmissionAction(
  input: z.infer<typeof evaluateLabSubmissionSchema>
): Promise<LabActionResult> {
  const parsed = evaluateLabSubmissionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Nota inválida." };
  }
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) return { ok: false, error: "Sesión institucional requerida." };

  const authCheck = assertAuthorizedRole(resolved.profile, [...STAFF_ROLES], {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, error: "Sin permisos para calificar prácticas." };
  }

  try {
    await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
      async (client) => {
        await client.query(
          `UPDATE public.mention_lab_submissions
              SET teacher_score = $2,
                  feedback = $3
            WHERE id = $1::uuid`,
          [
            parsed.data.submissionId,
            parsed.data.teacherScore,
            parsed.data.feedback?.trim() || null,
          ]
        );

        if (parsed.data.evaluationItemId) {
          await callNeonRpcScalar(client, "siga_registrar_nota", {
            p_evaluation_item_id: parsed.data.evaluationItemId,
            p_enrollment_id: parsed.data.enrollmentId,
            p_numeric_score: parsed.data.teacherScore,
            p_literal_grade: null,
            p_source: "mention_lab",
            p_reason: "Calificación directa desde Laboratorio Práctico de Mención",
          });
        }
      }
    );
    revalidatePath(`/aula-virtual/${parsed.data.slug}`);
    revalidatePath("/docente/notas");
    return {
      ok: true,
      message: parsed.data.evaluationItemId
        ? "Práctica evaluada y sincronizada en la planilla oficial."
        : "Evaluación registrada en la práctica.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo guardar la calificación.",
    };
  }
}
