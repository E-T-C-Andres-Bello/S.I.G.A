"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import {
  createCompanySchema,
  createDirectPlacementSchema,
  emitInternshipDocSchema,
  generateMagicLinkSchema,
  reviewProposalSchema,
  toggleCompanySchema,
} from "./coordinacion-schemas";

export type PasantiasActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; message: string };

async function getAuthorizedActor() {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(
    profile,
    ["coordinador_pasantias", "direccion", "control_estudios"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok) return { ok: false as const, message: auth.message };
  return { ok: true as const, profile };
}

export async function createCompanyAction(
  input: unknown
): Promise<PasantiasActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = createCompanySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de empresa inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `INSERT INTO public.internship_companies (
             rif, business_name, sector, parish_zone, address,
             contact_name, contact_email, contact_phone, available_slots, is_active
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::smallint, true)
           RETURNING id`,
          [
            parsed.data.rif,
            parsed.data.businessName,
            parsed.data.sector,
            parsed.data.parishZone,
            parsed.data.address,
            parsed.data.contactName,
            parsed.data.contactEmail || null,
            parsed.data.contactPhone || null,
            parsed.data.availableSlots,
          ]
        )
    );
    revalidatePath("/pasantias");
    return { ok: true };
  } catch {
    return {
      ok: false,
      message:
        "No fue posible registrar la empresa (verifica que el RIF no esté duplicado).",
    };
  }
}

export async function toggleCompanyActiveAction(
  input: unknown
): Promise<PasantiasActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = toggleCompanySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud inválida." };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `UPDATE public.internship_companies
              SET is_active = $2, updated_at = now()
            WHERE id = $1::uuid
            RETURNING id`,
          [parsed.data.companyId, parsed.data.isActive]
        )
    );
    revalidatePath("/pasantias");
    return { ok: true };
  } catch {
    return { ok: false, message: "No se pudo actualizar la empresa." };
  }
}

export async function reviewProposalAction(
  input: unknown
): Promise<PasantiasActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = reviewProposalSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de revisión inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_aprobar_propuesta_pasantia", {
          p_proposal_id: parsed.data.proposalId,
          p_decision: parsed.data.decision,
          p_academic_tutor_user_id: parsed.data.academicTutorUserId ?? null,
          p_admin_feedback: parsed.data.adminFeedback ?? null,
          p_ai_match_score: parsed.data.aiMatchScore ?? null,
        })
    );
    revalidatePath("/pasantias");
    return { ok: true };
  } catch {
    return {
      ok: false,
      message:
        "No fue posible procesar la propuesta (verifica haber seleccionado un tutor académico).",
    };
  }
}

export async function createDirectPlacementAction(
  input: unknown
): Promise<PasantiasActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = createDirectPlacementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Datos de asignación inválidos.",
    };
  }

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `INSERT INTO public.internship_placements (
             enrollment_id, company_id, academic_tutor_user_id,
             company_tutor_name, company_tutor_email, ai_match_score,
             start_date, end_date, status
           ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::date, $8::date, 'active')
           RETURNING id`,
          [
            parsed.data.enrollmentId,
            parsed.data.companyId,
            parsed.data.academicTutorUserId,
            parsed.data.companyTutorName,
            parsed.data.companyTutorEmail || null,
            parsed.data.aiMatchScore ?? null,
            parsed.data.startDate,
            parsed.data.endDate,
          ]
        )
    );
    revalidatePath("/pasantias");
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "No fue posible asignar al pasante a la empresa seleccionada.",
    };
  }
}

export async function emitInternshipDocumentAction(
  input: unknown
): Promise<PasantiasActionResult<{ verificationCode: string }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = emitInternshipDocSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Documento inválido." };
  }

  try {
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{ verificationCode: string }>(
          client,
          "siga_emitir_documento_pasantia",
          {
            p_placement_id: parsed.data.placementId,
            p_document_type: parsed.data.documentType,
          }
        )
    );
    revalidatePath("/pasantias");
    return {
      ok: true,
      data: { verificationCode: res?.verificationCode ?? "" },
    };
  } catch {
    return {
      ok: false,
      message: "No fue posible emitir la carta oficial con código QR.",
    };
  }
}

export async function generateMagicLinkAction(
  input: unknown
): Promise<PasantiasActionResult<{ path: string; expiresAt: string }>> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = generateMagicLinkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Correo del tutor inválido.",
    };
  }

  const rawToken = randomBytes(24).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken, "utf8").digest("hex");
  const expiresAt = new Date(
    Date.now() + parsed.data.daysValid * 86_400_000
  ).toISOString();

  try {
    await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow(
          client,
          `INSERT INTO public.internship_magic_links (
             placement_id, token_hash, tutor_email, expires_at, max_uses
           ) VALUES ($1::uuid, $2, $3, $4::timestamptz, 1)
           RETURNING id`,
          [parsed.data.placementId, tokenHash, parsed.data.tutorEmail, expiresAt]
        )
    );
    return {
      ok: true,
      data: {
        path: `/evaluar-pasantia/${rawToken}`,
        expiresAt,
      },
    };
  } catch {
    return {
      ok: false,
      message: "No fue posible generar el enlace único de evaluación.",
    };
  }
}

