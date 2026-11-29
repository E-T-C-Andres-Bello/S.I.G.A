"use server";

import { revalidatePath } from "next/cache";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";
import {
  computeTutorRubricAverage,
  tutorEvaluationSchema,
  tutorReviewReportSchema,
  tutorReviewWeeklyLogSchema,
  type AcademicTutorRubricKey,
} from "@/lib/validators/pasantias";
import type { InternshipActionResult } from "./student-internship-actions";

const ALLOWED_TUTOR_ROLES = [
  "docente",
  "coordinador_mencion",
  "coordinador_pasantias",
  "direccion",
] as const;

function revalidateTutorPaths() {
  revalidatePath("/pasantias/tutor");
  revalidatePath("/pasantias");
}

export async function reviewWeeklyLogAsTutorAction(rawInput: {
  logId: string;
  approved: boolean;
  tutorComment?: string;
}): Promise<InternshipActionResult<{ logId: string; approved: boolean }>> {
  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de pasantías no está disponible en este momento.",
    };
  }

  const parsed = tutorReviewWeeklyLogSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos de validación antes de continuar.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return {
      ok: false,
      message: "Tu sesión institucional expiró. Inicia sesión nuevamente.",
    };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, ALLOWED_TUTOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  try {
    const rpcRes = await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          log_id?: string;
          tutor_approved?: boolean;
        }>(client, "siga_tutor_revisar_bitacora_pasantia", {
          p_log_id: parsed.data.logId,
          p_approved: parsed.data.approved,
          p_tutor_comment: parsed.data.tutorComment,
        })
    );

    if (!rpcRes?.ok || !rpcRes.log_id) {
      return {
        ok: false,
        message: "No se pudo actualizar la validación de la bitácora.",
      };
    }

    revalidateTutorPaths();
    return {
      ok: true,
      data: {
        logId: rpcRes.log_id,
        approved: Boolean(rpcRes.tutor_approved),
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("No eres el tutor")) {
      return {
        ok: false,
        message: "Solo el tutor académico asignado puede validar esta bitácora.",
      };
    }
    return {
      ok: false,
      message: "No se pudo registrar la revisión de la bitácora.",
    };
  }
}

export async function reviewReportAsTutorAction(rawInput: {
  reportId: string;
  academicStatus: "approved" | "changes_requested";
  tutorFeedback?: string;
}): Promise<
  InternshipActionResult<{ reportId: string; academicStatus: string }>
> {
  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de pasantías no está disponible en este momento.",
    };
  }

  const parsed = tutorReviewReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa el dictamen y las observaciones antes de enviar.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return {
      ok: false,
      message: "Tu sesión institucional expiró. Inicia sesión nuevamente.",
    };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, ALLOWED_TUTOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  try {
    const rpcRes = await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          report_id?: string;
          academic_status?: string;
        }>(client, "siga_tutor_revisar_informe_pasantia", {
          p_report_id: parsed.data.reportId,
          p_academic_status: parsed.data.academicStatus,
          p_tutor_feedback: parsed.data.tutorFeedback,
        })
    );

    if (!rpcRes?.ok || !rpcRes.report_id) {
      return {
        ok: false,
        message: "No se pudo registrar el dictamen del informe.",
      };
    }

    revalidateTutorPaths();
    return {
      ok: true,
      data: {
        reportId: rpcRes.report_id,
        academicStatus: rpcRes.academic_status ?? parsed.data.academicStatus,
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("No eres el tutor")) {
      return {
        ok: false,
        message: "Solo el tutor académico asignado puede dictaminar este informe.",
      };
    }
    if (msg.includes("correcciones")) {
      return { ok: false, message: msg };
    }
    return {
      ok: false,
      message: "No se pudo guardar la revisión del informe.",
    };
  }
}

export async function submitAcademicTutorEvaluationAction(rawInput: {
  placementId: string;
  rubricScores: Record<AcademicTutorRubricKey, number>;
  observations?: string;
}): Promise<
  InternshipActionResult<{ evaluationId: string; finalScore: number }>
> {
  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de pasantías no está disponible en este momento.",
    };
  }

  const parsed = tutorEvaluationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los puntajes de la rúbrica (escala 1 a 20).",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return {
      ok: false,
      message: "Tu sesión institucional expiró. Inicia sesión nuevamente.",
    };
  }

  const authCheck = assertAuthorizedRole(resolved.profile, ALLOWED_TUTOR_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  const finalScore = computeTutorRubricAverage(parsed.data.rubricScores);

  try {
    const rpcRes = await withUserDb(
      {
        authUserId: resolved.profile.authUserId,
        email: resolved.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          evaluation_id?: string;
          final_score?: number;
        }>(client, "siga_tutor_evaluar_pasantia", {
          p_placement_id: parsed.data.placementId,
          p_rubric_scores_json: parsed.data.rubricScores,
          p_final_score: finalScore,
          p_observations: parsed.data.observations,
        })
    );

    if (!rpcRes?.ok || !rpcRes.evaluation_id) {
      return {
        ok: false,
        message: "No se pudo guardar la evaluación académica.",
      };
    }

    revalidateTutorPaths();
    return {
      ok: true,
      data: {
        evaluationId: rpcRes.evaluation_id,
        finalScore: Number(rpcRes.final_score ?? finalScore),
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("No eres el tutor")) {
      return {
        ok: false,
        message: "Solo el tutor académico asignado puede evaluar a este pasante.",
      };
    }
    return {
      ok: false,
      message: "No se pudo registrar la evaluación académica.",
    };
  }
}
