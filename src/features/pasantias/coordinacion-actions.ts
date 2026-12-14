"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import {
  assertAuthorizedRole,
  PASANTIAS_READ_ROLES,
  PASANTIAS_WRITE_ROLES,
} from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import {
  createCompanySchema,
  createDirectPlacementSchema,
  emitBatchInternshipDocsSchema,
  emitInternshipDocSchema,
  generateMagicLinkSchema,
  reviewProposalSchema,
  toggleCompanySchema,
  updateCompanySchema,
  type PlacementDeepDetail,
} from "./coordinacion-schemas";

export type PasantiasActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; message: string };

async function getAuthorizedActor() {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, PASANTIAS_WRITE_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) return { ok: false as const, message: auth.message };
  return { ok: true as const, profile };
}

async function getPlacementReadActor() {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, PASANTIAS_READ_ROLES, {
    requireVerifiedWorkspace: true,
  });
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

export async function updateCompanyAction(
  input: unknown
): Promise<PasantiasActionResult> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = updateCompanySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Datos de empresa inválidos.",
    };
  }

  try {
    const updated = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `UPDATE public.internship_companies
              SET rif = $2,
                  business_name = $3,
                  sector = $4,
                  parish_zone = $5,
                  address = $6,
                  contact_name = $7,
                  contact_email = $8,
                  contact_phone = $9,
                  available_slots = $10::smallint,
                  updated_at = now()
            WHERE id = $1::uuid
            RETURNING id`,
          [
            parsed.data.companyId,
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
    if (!updated) {
      return { ok: false, message: "Empresa receptora no encontrada." };
    }
    revalidatePath("/pasantias");
    return { ok: true };
  } catch {
    return {
      ok: false,
      message:
        "No fue posible actualizar la empresa (verifica que el RIF no esté duplicado).",
    };
  }
}

export async function emitBatchInternshipDocumentsAction(input: unknown): Promise<
  PasantiasActionResult<{
    newCount: number;
    reusedCount: number;
    documents: Array<{
      placementId: string;
      documentId: string;
      verificationCode: string;
      studentName: string;
      companyName: string;
    }>;
  }>
> {
  const actor = await getAuthorizedActor();
  if (!actor.ok) return actor;

  const parsed = emitBatchInternshipDocsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Selección de pasantes inválida.",
    };
  }

  try {
    const res = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok: boolean;
          newCount: number;
          reusedCount: number;
          documents: Array<{
            placementId: string;
            documentId: string;
            verificationCode: string;
            studentName: string;
            companyName: string;
          }>;
        }>(client, "siga_emitir_cartas_pasantia_lote", {
          p_placement_ids: parsed.data.placementIds,
          p_document_type: parsed.data.documentType,
        })
    );

    revalidatePath("/pasantias");
    revalidatePath("/estudiante/pasantias");
    revalidatePath("/estudiante/tramites");
    revalidatePath("/notificaciones");

    return {
      ok: true,
      data: {
        newCount: Number(res?.newCount ?? 0),
        reusedCount: Number(res?.reusedCount ?? 0),
        documents: Array.isArray(res?.documents) ? res.documents : [],
      },
    };
  } catch {
    return {
      ok: false,
      message:
        "No fue posible emitir el lote de cartas oficiales con código QR.",
    };
  }
}

export async function getPlacementDeepDetailsAction(
  placementId: string
): Promise<PasantiasActionResult<PlacementDeepDetail>> {
  const actor = await getPlacementReadActor();
  if (!actor.ok) return actor;

  if (!z.string().uuid().safeParse(placementId).success) {
    return { ok: false, message: "Expediente de pasantía inválido." };
  }

  try {
    const detail = await withUserDb(
      { authUserId: actor.profile.authUserId, email: actor.profile.authEmail },
      async (client) => {
        const [logsRes, reportsRes, evalsRes] = await Promise.all([
          client.query<{
            id: string;
            week_number: number;
            hours_logged: number;
            activities_summary: string;
            tutor_approved: boolean;
            tutor_comment: string | null;
            created_at: string;
          }>(
            `SELECT id, week_number, hours_logged, activities_summary,
                    tutor_approved, tutor_comment, created_at
               FROM public.internship_weekly_logs
              WHERE placement_id = $1::uuid
              ORDER BY week_number ASC`,
            [placementId]
          ),
          client.query<{
            id: string;
            version_number: number;
            academic_status: string;
            created_at: string;
          }>(
            `SELECT id, version_number, academic_status, created_at
               FROM public.internship_reports
              WHERE placement_id = $1::uuid
              ORDER BY version_number DESC`,
            [placementId]
          ),
          client.query<{
            id: string;
            evaluator_type: "company_tutor" | "academic_tutor";
            final_score: number;
            observations: string | null;
            submitted_at: string;
          }>(
            `SELECT id, evaluator_type, final_score, observations, submitted_at
               FROM public.internship_evaluations
              WHERE placement_id = $1::uuid
              ORDER BY submitted_at DESC`,
            [placementId]
          ),
        ]);

        const weeklyLogs = logsRes.rows.map((w) => ({
          id: w.id,
          weekNumber: Number(w.week_number),
          hoursLogged: Number(w.hours_logged),
          activitiesSummary: w.activities_summary,
          tutorApproved: Boolean(w.tutor_approved),
          tutorComment: w.tutor_comment,
          createdAt: w.created_at,
        }));

        const totalLoggedHours = weeklyLogs.reduce(
          (acc, w) => acc + w.hoursLogged,
          0
        );
        const totalApprovedHours = weeklyLogs
          .filter((w) => w.tutorApproved)
          .reduce((acc, w) => acc + w.hoursLogged, 0);

        return {
          placementId,
          totalApprovedHours,
          totalLoggedHours,
          weeklyLogs,
          reports: reportsRes.rows.map((r) => ({
            id: r.id,
            versionNumber: Number(r.version_number),
            academicStatus: r.academic_status,
            createdAt: r.created_at,
          })),
          evaluations: evalsRes.rows.map((ev) => ({
            id: ev.id,
            evaluatorType: ev.evaluator_type,
            finalScore: Number(ev.final_score),
            observations: ev.observations,
            submittedAt: ev.submitted_at,
          })),
        } satisfies PlacementDeepDetail;
      }
    );

    return { ok: true, data: detail };
  } catch {
    return {
      ok: false,
      message: "No fue posible cargar el expediente del pasante.",
    };
  }
}

