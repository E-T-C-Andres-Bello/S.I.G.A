"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { BatchBoletinesPayload } from "@/components/pdf/BatchBoletinesPdf";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";
import { resolveNeonFunctionUrl } from "@/lib/db/neon-functions";
import { devWarn } from "@/lib/dev-logger";
import {
  adminDirectIssueDocumentSchema,
  adminManageRequestSchema,
  adminRevokeDocumentSchema,
  type AdminDirectIssueDocumentInput,
  type AdminManageRequestInput,
  type AdminRevokeDocumentInput,
} from "@/lib/validators/control-estudios-tramites";
import {
  adminSaveFeeConfigSchema,
  type AdminSaveFeeConfigInput,
} from "@/lib/validators/tramites-aranceles";

type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? Record<never, never> : { data: T }))
  | { ok: false; message: string; code?: string };

const ALLOWED_TRAMITES_ADMIN_ROLES = [
  "control_estudios",
  "direccion",
] as const;

/**
 * Despacha en segundo plano (best-effort) el correo electrónico de resolución
 * hacia la Neon Function `studentreqmail` -> n8n / Mailtrap.
 * Nunca bloquea ni revierte una gestión ya guardada en PostgreSQL.
 */
async function dispatchRequestResolvedEmailWorkflow(
  requestId: string
): Promise<void> {
  const targetUrl = resolveNeonFunctionUrl(
    "studentreqmail",
    "NEON_FUNCTION_STUDENTREQMAIL_URL"
  );
  if (!targetUrl) {
    return;
  }

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const webhookSecret = process.env.WORKFLOW_WEBHOOK_SECRET?.trim();
    if (webhookSecret) {
      headers["x-siga-workflow-secret"] = webhookSecret;
    }

    const res = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        record_id: requestId,
        event_type: "resolved",
      }),
      redirect: "error",
      signal: AbortSignal.timeout(4_500),
    });

    if (!res.ok) {
      devWarn(
        "neon:functions",
        "studentreqmail (resolved) respondió estado no exitoso",
        { status: res.status }
      );
    }
  } catch (error) {
    devWarn(
      "neon:functions",
      "No se pudo invocar studentreqmail (resolved); el trámite ya fue actualizado",
      { reason: error instanceof Error ? error.message : "unknown" }
    );
  }
}

function mapAdminPgRpcError(err: unknown): { message: string; code?: string } {
  const pgErr =
    err && typeof err === "object"
      ? (err as { code?: string; message?: string })
      : null;

  if (!pgErr) {
    return { message: "Ocurrió un error inesperado al procesar la operación." };
  }
  if (pgErr.code === "42883") {
    return {
      code: "unavailable",
      message:
        "Esta función administrativa aún no está habilitada en la plataforma. Contacta a soporte técnico.",
    };
  }
  if (pgErr.code === "42501") {
    return {
      code: "forbidden",
      message:
        "No cuentas con permisos vigentes para gestionar trámites institucionales.",
    };
  }
  if (pgErr.code === "23505") {
    return {
      code: "duplicate",
      message: "Ya existe un registro conflictivo con esos mismos datos.",
    };
  }
  if (pgErr.code === "22023" || pgErr.code === "P0002") {
    return {
      code: "validation",
      message:
        "La solicitud o documento no cumple las condiciones requeridas para esta transición. Verifica el estado e intenta de nuevo.",
    };
  }
  return {
    code: "internal_error",
    message: "No se pudo completar la operación en este momento. Intenta de nuevo.",
  };
}

async function requireControlEstudiosAdminProfile() {
  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false as const,
      message: "El servicio institucional no está disponible temporalmente.",
    };
  }

  const profile = await getAuthenticatedDashboardContext();
  const authCheck = assertAuthorizedRole(profile, ALLOWED_TRAMITES_ADMIN_ROLES, {
    requireVerifiedWorkspace: true,
  });

  if (!authCheck.ok) {
    return { ok: false as const, message: authCheck.message };
  }

  return { ok: true as const, profile };
}

function revalidateTramitesEcosystem() {
  revalidatePath("/control-estudios");
  revalidatePath("/control-estudios/tramites");
  revalidatePath("/estudiante");
  revalidatePath("/estudiante/tramites");
  revalidatePath("/analitica");
}

export interface ManagedDocumentSummary {
  id: string;
  verificationCode: string;
  documentHash: string;
  documentType: string;
  status: "valid" | "revoked";
  issuedAt: string;
  payloadSnapshot: Record<string, unknown>;
}

/**
 * Cambia el estado de una solicitud estudiantil (En revisión, Aprobada,
 * Entregada o Rechazada), emite documento QR si aplica y dispara avisos.
 */
export async function manageStudentRequestAdminAction(
  input: AdminManageRequestInput
): Promise<
  ActionResult<{
    requestId: string;
    status: string;
    officialDocument: ManagedDocumentSummary | null;
  }>
> {
  const parsed = adminManageRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los campos antes de actualizar la solicitud.",
    };
  }

  const auth = await requireControlEstudiosAdminProfile();
  if (!auth.ok) return auth;

  try {
    const raw = await withUserDb(
      {
        authUserId: auth.profile.authUserId,
        email: auth.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{
          request?: { id?: string; status?: string };
          official_document?: {
            id?: string;
            verification_code?: string;
            document_hash?: string;
            document_type?: string;
            status?: "valid" | "revoked";
            issued_at?: string;
            payload_snapshot?: Record<string, unknown>;
          } | null;
        }>(client, "siga_gestionar_solicitud_estudiante", {
          p_request_id: parsed.data.requestId,
          p_next_status: parsed.data.nextStatus,
          p_resolution_note: parsed.data.resolutionNote || undefined,
          p_institutional_email: parsed.data.institutionalEmail || undefined,
          p_issue_document: parsed.data.issueDocument ?? true,
          p_payment_decision: parsed.data.paymentDecision ?? undefined,
        })
    );

    if (
      parsed.data.nextStatus === "approved" ||
      parsed.data.nextStatus === "rejected" ||
      parsed.data.nextStatus === "delivered"
    ) {
      const targetRequestId = parsed.data.requestId;
      after(async () => {
        await dispatchRequestResolvedEmailWorkflow(targetRequestId);
      });
    }

    revalidateTramitesEcosystem();

    const doc = raw?.official_document;
    return {
      ok: true,
      data: {
        requestId: raw?.request?.id ?? parsed.data.requestId,
        status: raw?.request?.status ?? parsed.data.nextStatus,
        officialDocument:
          doc && doc.id && doc.verification_code
            ? {
                id: doc.id,
                verificationCode: doc.verification_code,
                documentHash: doc.document_hash ?? "",
                documentType: doc.document_type ?? "",
                status: doc.status ?? "valid",
                issuedAt: doc.issued_at ?? new Date().toISOString(),
                payloadSnapshot:
                  doc.payload_snapshot && typeof doc.payload_snapshot === "object"
                    ? doc.payload_snapshot
                    : {},
              }
            : null,
      },
    };
  } catch (err) {
    const mapped = mapAdminPgRpcError(err);
    return { ok: false, message: mapped.message, code: mapped.code };
  }
}

/**
 * Emite un documento oficial verificable por QR directamente desde Secretaría
 * sin requerir solicitud previa del estudiante.
 */
export async function issueOfficialDocumentAdminAction(
  input: AdminDirectIssueDocumentInput
): Promise<ActionResult<{ officialDocument: ManagedDocumentSummary }>> {
  const parsed = adminDirectIssueDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos para emitir el documento oficial.",
    };
  }

  const auth = await requireControlEstudiosAdminProfile();
  if (!auth.ok) return auth;

  try {
    const raw = await withUserDb(
      {
        authUserId: auth.profile.authUserId,
        email: auth.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{
          official_document?: {
            id?: string;
            verification_code?: string;
            document_hash?: string;
            document_type?: string;
            status?: "valid" | "revoked";
            issued_at?: string;
            payload_snapshot?: Record<string, unknown>;
          };
        }>(client, "siga_emitir_documento_oficial", {
          p_student_user_id: parsed.data.studentUserId,
          p_document_type: parsed.data.documentType,
          p_note: parsed.data.note || undefined,
        })
    );

    const doc = raw?.official_document;
    if (!doc?.id || !doc.verification_code) {
      return {
        ok: false,
        message: "No se recibió confirmación del documento emitido.",
      };
    }

    revalidateTramitesEcosystem();

    return {
      ok: true,
      data: {
        officialDocument: {
          id: doc.id,
          verificationCode: doc.verification_code,
          documentHash: doc.document_hash ?? "",
          documentType: doc.document_type ?? parsed.data.documentType,
          status: doc.status ?? "valid",
          issuedAt: doc.issued_at ?? new Date().toISOString(),
          payloadSnapshot:
            doc.payload_snapshot && typeof doc.payload_snapshot === "object"
              ? doc.payload_snapshot
              : {},
        },
      },
    };
  } catch (err) {
    const mapped = mapAdminPgRpcError(err);
    return { ok: false, message: mapped.message, code: mapped.code };
  }
}

/**
 * Revoca un documento oficial vigente; la anulación se refleja de inmediato
 * en el portal público de verificación QR.
 */
export async function revokeOfficialDocumentAdminAction(
  input: AdminRevokeDocumentInput
): Promise<ActionResult<{ documentId: string; verificationCode: string }>> {
  const parsed = adminRevokeDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Indica un motivo válido para revocar el documento.",
    };
  }

  const auth = await requireControlEstudiosAdminProfile();
  if (!auth.ok) return auth;

  try {
    const raw = await withUserDb(
      {
        authUserId: auth.profile.authUserId,
        email: auth.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{
          document_id?: string;
          verification_code?: string;
        }>(client, "siga_revocar_documento_oficial", {
          p_document_id: parsed.data.documentId,
          p_reason: parsed.data.reason,
        })
    );

    revalidateTramitesEcosystem();

    return {
      ok: true,
      data: {
        documentId: raw?.document_id ?? parsed.data.documentId,
        verificationCode: raw?.verification_code ?? "",
      },
    };
  } catch (err) {
    const mapped = mapAdminPgRpcError(err);
    return { ok: false, message: mapped.message, code: mapped.code };
  }
}

/**
 * Actualiza de forma atómica los aranceles en Bolívares (`Bs.`) por tipo de
 * trámite y los datos oficiales de Pago Móvil / Transferencia / Taquilla.
 * Permitido para Control de Estudios y Dirección con auditoría de autor.
 */
export async function saveTramiteFeeConfigAdminAction(
  input: AdminSaveFeeConfigInput
): Promise<ActionResult<{ updatedAt: string }>> {
  const parsed = adminSaveFeeConfigSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los montos y datos de pago antes de guardar.",
    };
  }

  const auth = await requireControlEstudiosAdminProfile();
  if (!auth.ok) return auth;

  const feesPayload = parsed.data.fees.map((f) => ({
    request_type: f.requestType,
    amount_bs: f.amountBs,
    is_active: f.isActive,
    notes: f.notes ?? null,
  }));

  const settingsPayload = {
    pago_movil_bank: parsed.data.paymentSettings.pagoMovilBank ?? null,
    pago_movil_phone: parsed.data.paymentSettings.pagoMovilPhone ?? null,
    pago_movil_rif_or_ci: parsed.data.paymentSettings.pagoMovilRifOrCi ?? null,
    account_holder_name: parsed.data.paymentSettings.accountHolderName ?? null,
    transfer_account_number:
      parsed.data.paymentSettings.transferAccountNumber ?? null,
    cashier_instructions:
      parsed.data.paymentSettings.cashierInstructions ?? null,
    allow_exoneration_request:
      parsed.data.paymentSettings.allowExonerationRequest,
  };

  try {
    const raw = await withUserDb(
      {
        authUserId: auth.profile.authUserId,
        email: auth.profile.authEmail,
      },
      (client) =>
        callNeonRpcScalar<{ updated_at?: string }>(
          client,
          "siga_guardar_config_aranceles_tramites",
          {
            p_fees: JSON.stringify(feesPayload),
            p_payment_settings: JSON.stringify(settingsPayload),
          }
        )
    );

    revalidatePath("/control-estudios/tramites");
    revalidatePath("/estudiante/tramites");

    return {
      ok: true,
      data: {
        updatedAt: raw?.updated_at ?? new Date().toISOString(),
      },
    };
  } catch (err) {
    const mapped = mapAdminPgRpcError(err);
    return { ok: false, message: mapped.message, code: mapped.code };
  }
}

const batchBoletinesInputSchema = z.object({
  sectionId: z.string().uuid("Sección inválida."),
  momentoId: z.string().uuid("Momento académico inválido."),
});

/**
 * Emite o reutiliza en lote los boletines oficiales verificables por QR de toda una sección
 * para el momento seleccionado, notificando automáticamente a los estudiantes activos.
 */
export async function issueSectionBoletinesBatchAction(input: {
  sectionId: string;
  momentoId: string;
}): Promise<ActionResult<BatchBoletinesPayload>> {
  const parsed = batchBoletinesInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation",
      message:
        parsed.error.issues[0]?.message ??
        "Selecciona una sección y momento académico válidos.",
    };
  }

  const gate = await requireControlEstudiosAdminProfile();
  if (!gate.ok) {
    return gate;
  }

  try {
    const payload = await withUserDb(
      { authUserId: gate.profile.authUserId, email: gate.profile.authEmail },
      async (client) =>
        callNeonRpcScalar<BatchBoletinesPayload & { ok?: boolean }>(
          client,
          "siga_emitir_boletines_seccion",
          {
            p_section_id: parsed.data.sectionId,
            p_momento_id: parsed.data.momentoId,
          }
        )
    );

    if (!payload || !Array.isArray(payload.boletines)) {
      return {
        ok: false,
        message: "No se recibieron datos de boletines para la sección.",
      };
    }

    revalidatePath("/control-estudios/gestion");
    revalidatePath("/control-estudios/tramites");
    revalidatePath("/estudiante/tramites");
    revalidatePath("/estudiante/historial");
    revalidatePath("/notificaciones");

    return { ok: true, data: payload };
  } catch (err) {
    const mapped = mapAdminPgRpcError(err);
    return { ok: false, message: mapped.message, code: mapped.code };
  }
}
