"use server";

import { revalidatePath } from "next/cache";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";
import {
  companyProposalSchema,
  weeklyLogCreateSchema,
  type CompanyProposalInput,
} from "@/lib/validators/pasantias";

export type InternshipActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; message: string };

export async function saveInternshipWeeklyLogAction(rawInput: {
  placementId: string;
  weekNumber: number;
  hoursLogged: number;
  activitiesSummary: string;
}): Promise<
  InternshipActionResult<{
    logId: string;
    weekNumber: number;
    hoursLogged: number;
  }>
> {
  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de pasantías no está disponible en este momento.",
    };
  }

  const parsed = weeklyLogCreateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos de la bitácora semanal antes de guardar.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return {
      ok: false,
      message: "Tu sesión institucional expiró. Inicia sesión nuevamente.",
    };
  }

  const { profile } = resolved;
  if (
    profile.primaryRole !== "estudiante" ||
    profile.accessTier !== "verified_workspace"
  ) {
    return {
      ok: false,
      message:
        "Debes contar con una cuenta estudiantil institucional activa para registrar bitácoras.",
    };
  }

  try {
    const rpcRes = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          log_id?: string;
          week_number?: number;
          hours_logged?: number;
        }>(client, "siga_registrar_bitacora_pasantia", {
          p_placement_id: parsed.data.placementId,
          p_week_number: parsed.data.weekNumber,
          p_hours_logged: parsed.data.hoursLogged,
          p_activities_summary: parsed.data.activitiesSummary,
        })
    );

    if (!rpcRes?.ok || !rpcRes.log_id) {
      return {
        ok: false,
        message: "No se pudo guardar la bitácora semanal. Intenta nuevamente.",
      };
    }

    revalidatePath("/pasantias");
    return {
      ok: true,
      data: {
        logId: rpcRes.log_id,
        weekNumber: Number(rpcRes.week_number ?? parsed.data.weekNumber),
        hoursLogged: Number(rpcRes.hours_logged ?? parsed.data.hoursLogged),
      },
    };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "";
    if (rawMsg.includes("validada por tu tutor")) {
      return {
        ok: false,
        message:
          "Esta semana ya fue validada por tu tutor académico y no puede editarse.",
      };
    }
    if (rawMsg.includes("6.º año")) {
      return {
        ok: false,
        message: "El registro de bitácoras está habilitado únicamente para 6.º año.",
      };
    }
    return {
      ok: false,
      message: "No se pudo registrar la bitácora semanal. Intenta nuevamente.",
    };
  }
}

export async function submitInternshipCompanyProposalAction(
  rawInput: CompanyProposalInput
): Promise<
  InternshipActionResult<{
    proposalId: string;
    isUpdate: boolean;
  }>
> {
  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de pasantías no está disponible en este momento.",
    };
  }

  const parsed = companyProposalSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los datos de la empresa y del tutor empresarial antes de enviar.",
    };
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return {
      ok: false,
      message: "Tu sesión institucional expiró. Inicia sesión nuevamente.",
    };
  }

  const { profile } = resolved;
  if (
    profile.primaryRole !== "estudiante" ||
    profile.accessTier !== "verified_workspace"
  ) {
    return {
      ok: false,
      message:
        "Debes contar con una cuenta estudiantil institucional activa para postular tu empresa.",
    };
  }

  const d = parsed.data;
  const isDirectory = d.mode === "directory";

  try {
    const rpcRes = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          proposal_id?: string;
          is_update?: boolean;
        }>(client, "siga_postular_empresa_pasantia", {
          p_existing_company_id: isDirectory ? d.existingCompanyId : null,
          p_company_business_name: isDirectory ? null : d.companyBusinessName,
          p_company_rif: isDirectory ? null : d.companyRif,
          p_company_sector: isDirectory ? null : d.companySector,
          p_company_parish_zone: isDirectory ? null : d.companyParishZone,
          p_company_address: isDirectory ? null : d.companyAddress,
          p_company_contact_name: isDirectory ? null : d.companyContactName,
          p_company_contact_email: isDirectory ? null : d.companyContactEmail,
          p_company_contact_phone: isDirectory ? null : d.companyContactPhone,
          p_department_name: d.departmentName,
          p_company_tutor_name: d.companyTutorName,
          p_company_tutor_role: d.companyTutorRole,
          p_company_tutor_email: d.companyTutorEmail,
          p_company_tutor_phone: d.companyTutorPhone,
          p_proposed_start_date: d.proposedStartDate,
          p_proposed_end_date: d.proposedEndDate,
          p_student_notes: d.studentNotes,
        })
    );

    if (!rpcRes?.ok || !rpcRes.proposal_id) {
      return {
        ok: false,
        message: "No se pudo enviar la postulación de empresa. Intenta nuevamente.",
      };
    }

    revalidatePath("/pasantias");
    return {
      ok: true,
      data: {
        proposalId: rpcRes.proposal_id,
        isUpdate: Boolean(rpcRes.is_update),
      },
    };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "";
    if (rawMsg.includes("6.º año")) {
      return {
        ok: false,
        message:
          "La postulación de empresa está habilitada únicamente para estudiantes de 6.º año.",
      };
    }
    if (rawMsg.includes("formalizada")) {
      return {
        ok: false,
        message:
          "Ya cuentas con una empresa formalizada para tu práctica profesional.",
      };
    }
    if (rawMsg.includes("RIF") || rawMsg.includes("fechas")) {
      return {
        ok: false,
        message: rawMsg,
      };
    }
    return {
      ok: false,
      message: "No se pudo enviar tu postulación de empresa. Intenta nuevamente.",
    };
  }
}
