"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import {
  createOrientationFollowupSchema,
  createOrientationRecordSchema,
  referStudentToOrientationSchema,
  resolveOrientationReferralSchema,
  sendCitationSchema,
} from "./schemas";

export type OrientacionActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; message: string };

async function getAuthorizedActor() {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, ["orientacion", "direccion"], {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) return { ok: false as const, message: auth.message };
  return { ok: true as const, profile };
}

export async function createOrientationRecordAction(
  input: unknown
): Promise<OrientacionActionResult<{ recordId: string }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = createOrientationRecordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos del expediente inválidos.",
    };
  }

  try {
    const cipherKey = process.env.ORIENTATION_CIPHER_KEY ?? null;
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ success: boolean; record_id: string }>(
          client,
          "siga_guardar_expediente_orientacion",
          {
            p_student_user_id: parsed.data.studentUserId,
            p_school_year_id: parsed.data.schoolYearId,
            p_case_code: parsed.data.caseCode,
            p_record_category: parsed.data.recordCategory,
            p_summary: parsed.data.summary,
            p_confidential_notes: parsed.data.confidentialNotes ?? null,
            p_risk_level: parsed.data.riskLevel,
            p_encryption_key: cipherKey,
          }
        )
    );
    revalidatePath("/control-estudios/orientacion");
    return { ok: true, data: { recordId: res?.record_id ?? "" } };
  } catch {
    return {
      ok: false,
      message:
        "No fue posible guardar el expediente (verifica que el código de caso no esté duplicado).",
    };
  }
}

export async function readConfidentialNotesAction(
  recordId: string
): Promise<OrientacionActionResult<{ confidentialNotes: string | null }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  if (!z.string().uuid().safeParse(recordId).success) {
    return { ok: false, message: "Expediente inválido." };
  }

  try {
    const cipherKey = process.env.ORIENTATION_CIPHER_KEY ?? null;
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ confidential_notes: string | null }>(
          client,
          "siga_leer_expediente_orientacion",
          {
            p_record_id: recordId,
            p_encryption_key: cipherKey,
          }
        )
    );
    return {
      ok: true,
      data: { confidentialNotes: res?.confidential_notes ?? null },
    };
  } catch {
    return {
      ok: false,
      message: "No fue posible descifrar las notas confidenciales del expediente.",
    };
  }
}

export async function addOrientationFollowupAction(
  input: unknown
): Promise<OrientacionActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = createOrientationFollowupSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de seguimiento inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        await querySingleRow(
          client,
          `INSERT INTO public.orientation_followups (
             orientation_record_id, session_date, observations, agreements, next_review_date, recorded_by
           ) VALUES ($1::uuid, $2::date, $3, $4, $5::date, $6::uuid)
           RETURNING id`,
          [
            parsed.data.orientationRecordId,
            parsed.data.sessionDate,
            parsed.data.observations,
            parsed.data.agreements || null,
            parsed.data.nextReviewDate || null,
            actor.profile.internalUserId,
          ]
        );
        await querySingleRow(
          client,
          `UPDATE public.orientation_records
              SET status = $2, updated_at = now()
            WHERE id = $1::uuid
            RETURNING id`,
          [parsed.data.orientationRecordId, parsed.data.newStatus]
        );
      }
    );
    revalidatePath("/control-estudios/orientacion");
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "No fue posible registrar el seguimiento en el expediente.",
    };
  }
}

export async function sendStudentCitationAction(
  input: unknown
): Promise<OrientacionActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = sendCitationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de citación inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `INSERT INTO public.notifications (
             recipient_user_id, category, title, body, action_url
           ) VALUES ($1::uuid, 'early_risk', $2, $3, '/notificaciones')
           RETURNING id`,
          [parsed.data.studentUserId, parsed.data.title, parsed.data.body]
        )
    );
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "No fue posible enviar la citación interna al estudiante.",
    };
  }
}

export async function referStudentToOrientationAction(
  input: unknown
): Promise<OrientacionActionResult<{ referralId: string; alreadyPending: boolean }>> {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(
    profile,
    [
      "direccion",
      "subdirector_academico",
      "subdirector_tecnico",
      "control_estudios",
      "orientacion",
      "coordinador_formacion_cientifica",
      "coordinador_formacion_general",
      "coordinador_mencion",
    ],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }

  const parsed = referStudentToOrientationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Datos de derivación inválidos.",
    };
  }

  try {
    const res = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok: boolean;
          referralId: string;
          alreadyPending: boolean;
        }>(client, "siga_derivar_estudiante_orientacion", {
          p_student_user_id: parsed.data.studentUserId,
          p_risk_level: parsed.data.riskLevel,
          p_reason: parsed.data.reason,
          p_source: parsed.data.source,
        })
    );

    revalidatePath("/control-estudios/orientacion");
    revalidatePath("/analitica");
    revalidatePath("/notificaciones");

    return {
      ok: true,
      data: {
        referralId: res?.referralId ?? "",
        alreadyPending: Boolean(res?.alreadyPending),
      },
    };
  } catch {
    return {
      ok: false,
      message:
        "No fue posible registrar la derivación al Departamento de Orientación.",
    };
  }
}

export async function resolveOrientationReferralAction(
  input: unknown
): Promise<OrientacionActionResult<{ referralId: string; status: string }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = resolveOrientationReferralSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Solicitud de resolución inválida.",
    };
  }

  try {
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok: boolean;
          referralId: string;
          status: string;
        }>(client, "siga_resolver_derivacion_orientacion", {
          p_referral_id: parsed.data.referralId,
          p_status: parsed.data.status,
          p_orientation_record_id: parsed.data.orientationRecordId ?? null,
        })
    );

    revalidatePath("/control-estudios/orientacion");
    return {
      ok: true,
      data: {
        referralId: res?.referralId ?? parsed.data.referralId,
        status: res?.status ?? parsed.data.status,
      },
    };
  } catch {
    return {
      ok: false,
      message: "No fue posible actualizar el estado de la derivación.",
    };
  }
}

