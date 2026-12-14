"use server";

import { revalidatePath } from "next/cache";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import {
  assertAuthorizedRole,
  PEST_COORD_WRITE_ROLES,
} from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";
import { devError } from "@/lib/dev-logger";
import {
  pestCoordinationManageSchema,
  pestCreateLogSchema,
  pestCreateProjectSchema,
  pestDeleteTaskSchema,
  pestFeedbackSchema,
  pestManageMembersSchema,
  pestReviewReportSchema,
  pestRubricEvaluationSchema,
  pestSaveBudgetSchema,
  pestSaveTaskSchema,
  pestUpdateProjectSheetSchema,
  type PestCoordinationManageInput,
  type PestCreateLogInput,
  type PestCreateProjectInput,
  type PestFeedbackInput,
  type PestManageMembersInput,
  type PestReviewReportInput,
  type PestRubricEvaluationInput,
  type PestSaveBudgetInput,
  type PestSaveTaskInput,
  type PestUpdateProjectSheetInput,
} from "@/lib/validators/proyectos";

export type PestActionResult<T = undefined> = T extends undefined
  ? { ok: true; message: string } | { ok: false; message: string }
  : { ok: true; message: string; data: T } | { ok: false; message: string };

const EDITOR_ROLES = [
  "estudiante",
  "docente",
  ...PEST_COORD_WRITE_ROLES,
] as const;

const TUTOR_OR_COORD_ROLES = [
  "docente",
  ...PEST_COORD_WRITE_ROLES,
] as const;

const COORD_ONLY_ROLES = PEST_COORD_WRITE_ROLES;

function revalidatePestRoutes() {
  revalidatePath("/estudiante/proyectos");
  revalidatePath("/docente/proyectos");
  revalidatePath("/proyectos/coordinacion");
  revalidatePath("/estudiante/portafolio");
}

function mapPestError(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const msg = error.message;
    // Mensajes de negocio controlados levantados por nuestros propios RPCs
    if (
      msg.includes("ya participa en un proyecto") ||
      msg.includes("ya está asignado") ||
      msg.includes("misma sección") ||
      msg.includes("1 y 6 integrantes") ||
      msg.includes("1.º a 5.º año") ||
      msg.includes("Solo el docente") ||
      msg.includes("Solo Coordinación") ||
      msg.includes("No tienes permiso") ||
      msg.includes("No cuentas con permisos") ||
      msg.includes("entre 0 y 5 puntos") ||
      msg.includes("responsable seleccionado")
    ) {
      return msg;
    }
  }
  return fallback;
}

export async function createPestProjectAction(
  rawInput: PestCreateProjectInput
): Promise<PestActionResult<{ projectId: string; approvalStatus: string }>> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestCreateProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Verifica los datos del proyecto.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, EDITOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    const res = await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          projectId?: string;
          approvalStatus?: string;
        }>(client, "siga_pest_crear_proyecto", {
          p_section_id: parsed.data.sectionId,
          p_title: parsed.data.title,
          p_productive_line: parsed.data.productiveLine,
          p_community_beneficiary: parsed.data.communityBeneficiary,
          p_problem_statement: parsed.data.problemStatement,
          p_general_objective: parsed.data.generalObjective,
          p_member_user_ids: parsed.data.memberUserIds,
          p_leader_user_id: parsed.data.leaderUserId,
        })
    );

    if (!res?.ok || !res.projectId) {
      return { ok: false, message: "No se pudo registrar el proyecto." };
    }

    revalidatePestRoutes();
    return {
      ok: true,
      message:
        res.approvalStatus === "proposed"
          ? "Propuesta enviada. Tu docente tutor la revisará pronto."
          : "Equipo y proyecto socioproductivo registrados correctamente.",
      data: {
        projectId: res.projectId,
        approvalStatus: res.approvalStatus ?? "proposed",
      },
    };
  } catch (error) {
    devError("proyectos:create", "Error creando proyecto PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No se pudo registrar el proyecto socioproductivo en este momento."
      ),
    };
  }
}

export async function updatePestProjectSheetAction(
  rawInput: PestUpdateProjectSheetInput
): Promise<PestActionResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestUpdateProjectSheetSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Revisa los campos de la ficha técnica.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, EDITOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_pest_actualizar_ficha", {
          p_project_id: parsed.data.projectId,
          p_title: parsed.data.title,
          p_productive_line: parsed.data.productiveLine,
          p_community_beneficiary: parsed.data.communityBeneficiary,
          p_problem_statement: parsed.data.problemStatement,
          p_general_objective: parsed.data.generalObjective,
          p_specific_objectives: JSON.stringify(parsed.data.specificObjectives),
          p_foda_matrix: JSON.stringify(parsed.data.fodaMatrix),
          p_systematization_summary: parsed.data.systematizationSummary,
          p_member_roles: parsed.data.memberRoles
            ? JSON.stringify(parsed.data.memberRoles)
            : null,
        })
    );

    revalidatePestRoutes();
    return {
      ok: true,
      message: "Ficha metodológica y matriz FODA actualizadas.",
    };
  } catch (error) {
    devError("proyectos:update-sheet", "Error actualizando ficha PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No fue posible guardar la ficha metodológica."
      ),
    };
  }
}

export async function managePestMembersAction(
  rawInput: PestManageMembersInput
): Promise<PestActionResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestManageMembersSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Verifica la selección de integrantes.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, TUTOR_OR_COORD_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_pest_gestionar_integrantes", {
          p_project_id: parsed.data.projectId,
          p_member_user_ids: parsed.data.memberUserIds,
          p_leader_user_id: parsed.data.leaderUserId,
        })
    );

    revalidatePestRoutes();
    return {
      ok: true,
      message: "Integrantes del equipo actualizados correctamente.",
    };
  } catch (error) {
    devError("proyectos:members", "Error actualizando integrantes PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No se pudo actualizar la nómina de integrantes."
      ),
    };
  }
}

export async function savePestTaskAction(
  rawInput: PestSaveTaskInput
): Promise<PestActionResult<{ taskId: string }>> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestSaveTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Revisa los datos de la tarea.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, EDITOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    const res = await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ ok?: boolean; taskId?: string }>(
          client,
          "siga_pest_guardar_tarea",
          {
            p_project_id: parsed.data.projectId,
            p_task_id: parsed.data.taskId,
            p_phase: parsed.data.phase,
            p_title: parsed.data.title,
            p_description: parsed.data.description,
            p_assignee_user_id: parsed.data.assigneeUserId,
            p_due_date: parsed.data.dueDate,
            p_priority: parsed.data.priority,
            p_status: parsed.data.status,
            p_verification_source: parsed.data.verificationSource,
          }
        )
    );

    if (!res?.ok || !res.taskId) {
      return { ok: false, message: "No se pudo guardar la actividad." };
    }

    revalidatePestRoutes();
    return {
      ok: true,
      message: parsed.data.taskId
        ? "Actividad actualizada en el plan de acción."
        : "Actividad agregada al plan de acción.",
      data: { taskId: res.taskId },
    };
  } catch (error) {
    devError("proyectos:save-task", "Error guardando tarea PEST", error);
    return {
      ok: false,
      message: mapPestError(error, "No se pudo guardar la actividad."),
    };
  }
}

export async function deletePestTaskAction(rawInput: {
  projectId: string;
  taskId: string;
}): Promise<PestActionResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestDeleteTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: "Identificador de tarea inválido." };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, EDITOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_pest_eliminar_tarea", {
          p_project_id: parsed.data.projectId,
          p_task_id: parsed.data.taskId,
        })
    );

    revalidatePestRoutes();
    return { ok: true, message: "Actividad retirada del plan de acción." };
  } catch (error) {
    devError("proyectos:delete-task", "Error eliminando tarea PEST", error);
    return {
      ok: false,
      message: mapPestError(error, "No se pudo eliminar la actividad."),
    };
  }
}

export async function createPestLogAction(
  rawInput: PestCreateLogInput
): Promise<PestActionResult<{ logId: string }>> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestCreateLogSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Verifica los campos de la bitácora.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, EDITOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    const res = await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ ok?: boolean; logId?: string }>(
          client,
          "siga_pest_registrar_bitacora",
          {
            p_project_id: parsed.data.projectId,
            p_phase: parsed.data.phase,
            p_week_number: parsed.data.weekNumber,
            p_activity_date: parsed.data.activityDate,
            p_title: parsed.data.title,
            p_summary: parsed.data.summary,
            p_materials_json: JSON.stringify(parsed.data.materials),
            p_evidence_storage_key: parsed.data.evidenceStorageKey,
            p_client_mutation_id: parsed.data.clientMutationId,
          }
        )
    );

    if (!res?.ok || !res.logId) {
      return { ok: false, message: "No se pudo registrar la bitácora." };
    }

    revalidatePestRoutes();
    return {
      ok: true,
      message: "Avance e insumos guardados en la bitácora del equipo.",
      data: { logId: res.logId },
    };
  } catch (error) {
    devError("proyectos:create-log", "Error guardando bitácora PEST", error);
    return {
      ok: false,
      message: mapPestError(error, "No se pudo guardar el registro en bitácora."),
    };
  }
}

export async function submitPestFeedbackAction(
  rawInput: PestFeedbackInput
): Promise<PestActionResult<{ logId: string }>> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestFeedbackSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa el texto de retroalimentación.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, TUTOR_OR_COORD_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    const res = await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ ok?: boolean; logId?: string }>(
          client,
          "siga_pest_emitir_retroalimentacion",
          {
            p_project_id: parsed.data.projectId,
            p_phase: parsed.data.phase,
            p_title: parsed.data.title,
            p_summary: parsed.data.summary,
            p_verdict: parsed.data.verdict,
            p_next_phase: parsed.data.nextPhase,
            p_next_approval_status: parsed.data.nextApprovalStatus,
          }
        )
    );

    if (!res?.ok || !res.logId) {
      return { ok: false, message: "No se pudo publicar la retroalimentación." };
    }

    revalidatePestRoutes();
    return {
      ok: true,
      message: "Retroalimentación oficial registrada y notificada al equipo.",
      data: { logId: res.logId },
    };
  } catch (error) {
    devError("proyectos:feedback", "Error emitiendo retroalimentación PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No fue posible publicar la retroalimentación."
      ),
    };
  }
}

export async function evaluatePestRubricAction(
  rawInput: PestRubricEvaluationInput
): Promise<PestActionResult<{ rubricTotal: number; feriaStatus: string }>> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestRubricEvaluationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Verifica las puntuaciones de la rúbrica (0 a 5 pts).",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, TUTOR_OR_COORD_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    const res = await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          rubricTotal?: number;
          feriaStatus?: string;
        }>(client, "siga_pest_evaluar_rubrica", {
          p_project_id: parsed.data.projectId,
          p_rubric_scores: JSON.stringify(parsed.data.rubricScores),
          p_nominate_feria: parsed.data.nominateFeria,
          p_observations: parsed.data.observations,
        })
    );

    if (!res?.ok || res.rubricTotal === undefined) {
      return { ok: false, message: "No se pudo guardar la evaluación." };
    }

    revalidatePestRoutes();
    return {
      ok: true,
      message: `Rúbrica registrada (${res.rubricTotal} / 20 pts) y equipo notificado.`,
      data: {
        rubricTotal: Number(res.rubricTotal),
        feriaStatus: res.feriaStatus ?? "none",
      },
    };
  } catch (error) {
    devError("proyectos:rubric", "Error evaluando rúbrica PEST", error);
    return {
      ok: false,
      message: mapPestError(error, "No se pudo registrar la rúbrica."),
    };
  }
}

export async function managePestCoordinationAction(
  rawInput: PestCoordinationManageInput
): Promise<PestActionResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestCoordinationManageSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Verifica los datos de coordinación.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, COORD_ONLY_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_pest_gestionar_coordinacion", {
          p_project_id: parsed.data.projectId,
          p_feria_status: parsed.data.feriaStatus,
          p_feria_stand_label: parsed.data.feriaStandLabel,
          p_feria_notes: parsed.data.feriaNotes,
          p_new_tutor_user_id: parsed.data.newTutorUserId,
          p_archive: parsed.data.archive,
        })
    );

    revalidatePestRoutes();
    return {
      ok: true,
      message: "Gestión de Feria y tutoría actualizada.",
    };
  } catch (error) {
    devError("proyectos:coordination", "Error en coordinación PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No se pudo actualizar la gestión de coordinación."
      ),
    };
  }
}

export async function savePestBudgetAction(
  rawInput: PestSaveBudgetInput
): Promise<PestActionResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestSaveBudgetSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los montos y rubros del presupuesto.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, EDITOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_pest_guardar_presupuesto", {
          p_project_id: parsed.data.projectId,
          p_budget_json: JSON.stringify(parsed.data.budget),
        })
    );

    revalidatePestRoutes();
    return {
      ok: true,
      message: "Presupuesto y plan de sostenibilidad actualizados.",
    };
  } catch (error) {
    devError("proyectos:budget", "Error guardando presupuesto PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No fue posible guardar el cuadro de presupuesto."
      ),
    };
  }
}

export async function reviewPestReportAction(
  rawInput: PestReviewReportInput
): Promise<PestActionResult> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio no está disponible temporalmente." };
  }

  const parsed = pestReviewReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Revisa los datos de la revisión.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return { ok: false, message: "Tu sesión institucional expiró." };
  }

  const authCheck = assertAuthorizedRole(
    resolved.profile,
    TUTOR_OR_COORD_ROLES,
    { requireVerifiedWorkspace: true }
  );
  if (!authCheck.ok) return { ok: false, message: authCheck.message };

  try {
    await withUserDb(
      { authUserId: resolved.profile.authUserId, email: resolved.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_pest_revisar_informe", {
          p_report_id: parsed.data.reportId,
          p_review_status: parsed.data.reviewStatus,
          p_tutor_feedback: parsed.data.tutorFeedback,
        })
    );

    revalidatePestRoutes();
    return {
      ok: true,
      message:
        parsed.data.reviewStatus === "approved"
          ? "Entrega PDF aprobada y equipo notificado."
          : "Se notificaron los ajustes solicitados al equipo.",
    };
  } catch (error) {
    devError("proyectos:review-report", "Error revisando informe PDF PEST", error);
    return {
      ok: false,
      message: mapPestError(
        error,
        "No fue posible registrar la revisión de la entrega PDF."
      ),
    };
  }
}
