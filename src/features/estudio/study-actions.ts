"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";
import {
  studyMutationSchema,
  type StudyMutationInput,
} from "@/lib/validators/study-zone";

export type StudyActionResult =
  | { ok: true; data?: Record<string, unknown> }
  | { ok: false; message: string; retryable?: boolean };

export async function syncStudyMutationAction(
  input: StudyMutationInput
): Promise<StudyActionResult> {
  const parsed = studyMutationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Los datos de estudio no son válidos.",
      retryable: false,
    };
  }

  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "Tu cambio quedó guardado en este dispositivo.",
      retryable: true,
    };
  }

  const profile = await getAuthenticatedDashboardContext();
  const authCheck = assertAuthorizedRole(profile, ["estudiante", "direccion"], {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message, retryable: false };
  }

  try {
    const res = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar<Record<string, unknown>>(
          client,
          "siga_sync_study_mutation",
          {
            p_operation: parsed.data.operation,
            p_client_mutation_id: parsed.data.clientMutationId,
            p_payload: JSON.stringify(parsed.data.payload),
          }
        )
    );

    revalidatePath("/estudiante");
    return { ok: true, data: res ?? {} };
  } catch (err) {
    const pgErr =
      err && typeof err === "object" ? (err as { code?: string }) : null;
    if (pgErr?.code === "42501" || pgErr?.code === "22023") {
      return {
        ok: false,
        message: "No se pudo validar este cambio en tu cuenta institucional.",
        retryable: false,
      };
    }
    return {
      ok: false,
      message:
        "Sin conexión con el servidor; el cambio quedó en cola local para sincronizarse automáticamente.",
      retryable: true,
    };
  }
}
