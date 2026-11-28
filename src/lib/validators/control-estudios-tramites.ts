import { z } from "zod";
import { isInstitutionalEmail } from "./auth";
import {
  STUDENT_REQUEST_TYPES,
  type StudentRequestStatus,
  type StudentRequestType,
} from "./student-portal";
import {
  ADMIN_PAYMENT_DECISIONS,
  TRAMITE_PAYMENT_STATUSES,
  requiresAdminPaymentDecision,
} from "./tramites-aranceles";

export const ADMIN_MANAGEABLE_TARGET_STATUSES = [
  "in_review",
  "approved",
  "rejected",
  "delivered",
] as const;

export type AdminManageableTargetStatus =
  (typeof ADMIN_MANAGEABLE_TARGET_STATUSES)[number];

export const DIRECT_ISSUE_DOCUMENT_TYPES = [
  "constancia_estudio",
  "constancia_inscripcion",
  "solvencia_institucional",
  "certificacion_notas",
  "boletin_momento",
] as const;

export type DirectIssueDocumentType =
  (typeof DIRECT_ISSUE_DOCUMENT_TYPES)[number];

export type SlaSeverity = "ok" | "warning" | "critical";

export const VALID_ADMIN_TRANSITIONS: Record<
  StudentRequestStatus,
  readonly AdminManageableTargetStatus[]
> = {
  pending: ["in_review", "approved", "rejected"],
  in_review: ["approved", "rejected"],
  approved: ["delivered"],
  rejected: [],
  delivered: [],
};

export function canTransitionStudentRequestStatus(
  current: StudentRequestStatus,
  next: AdminManageableTargetStatus
): boolean {
  return VALID_ADMIN_TRANSITIONS[current].includes(next);
}

/**
 * Mapea un tipo de solicitud estudiantil al tipo de documento oficial emitido
 * al aprobarlo, o `null` si el trámite no emite PDF verificable.
 */
export function resolveDocumentTypeForRequest(
  requestType: StudentRequestType
): DirectIssueDocumentType | null {
  switch (requestType) {
    case "constancia_estudio":
      return "constancia_estudio";
    case "constancia_inscripcion":
      return "constancia_inscripcion";
    case "solvencia":
      return "solvencia_institucional";
    default:
      return null;
  }
}

export function formatRequestReferenceCode(requestId: string): string {
  return `TRM-${requestId.replace(/[^a-f0-9]/gi, "").slice(0, 8).toUpperCase()}`;
}

/**
 * Clasifica la antigüedad en horas de una solicitud activa para el semáforo SLA:
 * - `ok`: < 24 h
 * - `warning`: 24 h a 48 h
 * - `critical`: >= 48 h
 */
export function classifyRequestSla(
  slaEnteredAtIso: string,
  status: StudentRequestStatus,
  nowMs: number = Date.now()
): { hoursElapsed: number; severity: SlaSeverity; label: string } {
  const enteredMs = Date.parse(slaEnteredAtIso);
  const diffHours = Number.isFinite(enteredMs)
    ? Math.max(0, (nowMs - enteredMs) / 3_600_000)
    : 0;
  const roundedHours = Math.round(diffHours * 10) / 10;

  const isOpen = status === "pending" || status === "in_review";
  if (!isOpen) {
    return {
      hoursElapsed: roundedHours,
      severity: "ok",
      label: "Cerrado",
    };
  }

  let severity: SlaSeverity = "ok";
  if (diffHours >= 48) {
    severity = "critical";
  } else if (diffHours >= 24) {
    severity = "warning";
  }

  let label: string;
  if (diffHours < 1) {
    const mins = Math.max(1, Math.round(diffHours * 60));
    label = `${mins} min`;
  } else if (diffHours < 24) {
    label = `${Math.round(diffHours)} h`;
  } else {
    const days = Math.floor(diffHours / 24);
    const remHours = Math.round(diffHours - days * 24);
    label = remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }

  return { hoursElapsed: roundedHours, severity, label };
}

export const adminManageRequestSchema = z
  .object({
    requestId: z.string().uuid("Identificador de solicitud inválido."),
    requestType: z.enum(STUDENT_REQUEST_TYPES),
    nextStatus: z.enum(ADMIN_MANAGEABLE_TARGET_STATUSES),
    resolutionNote: z
      .string()
      .trim()
      .max(800, "La observación oficial no puede superar los 800 caracteres.")
      .optional(),
    institutionalEmail: z
      .string()
      .trim()
      .toLowerCase()
      .max(160, "El correo institucional es demasiado largo.")
      .optional(),
    issueDocument: z.boolean().optional(),
    paymentDecision: z.enum(ADMIN_PAYMENT_DECISIONS).optional(),
    feeAmountBs: z.number().min(0).optional(),
    currentPaymentStatus: z.enum(TRAMITE_PAYMENT_STATUSES).optional(),
  })
  .superRefine((data, ctx) => {
    const note = data.resolutionNote?.trim() ?? "";

    if (data.nextStatus === "rejected" && note.length < 6) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolutionNote"],
        message: "Indica el motivo del rechazo (mínimo 6 caracteres).",
      });
    }

    if (
      data.nextStatus === "approved" &&
      data.requestType === "revision_notas" &&
      note.length < 6
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolutionNote"],
        message:
          "Incluye la respuesta oficial de la revisión de calificación (mínimo 6 caracteres).",
      });
    }

    if (
      requiresAdminPaymentDecision({
        feeAmountBs: data.feeAmountBs ?? 0,
        currentPaymentStatus: data.currentPaymentStatus ?? "not_required",
        nextStatus: data.nextStatus,
      }) &&
      data.paymentDecision !== "verified" &&
      data.paymentDecision !== "exonerated"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentDecision"],
        message:
          "Selecciona si el arancel fue verificado o exonerado antes de aprobar el trámite.",
      });
    }

    const email = data.institutionalEmail?.trim() ?? "";
    if (email.length > 0) {
      const validFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      if (!validFormat || !isInstitutionalEmail(email)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["institutionalEmail"],
          message:
            "El correo institucional debe tener formato válido y terminar en @etcandresbello.org.",
        });
      }
    }
  });

export type AdminManageRequestInput = z.infer<typeof adminManageRequestSchema>;

export const adminDirectIssueDocumentSchema = z.object({
  studentUserId: z.string().uuid("Selecciona un estudiante válido."),
  documentType: z.enum(DIRECT_ISSUE_DOCUMENT_TYPES),
  note: z
    .string()
    .trim()
    .max(600, "La observación no puede superar los 600 caracteres.")
    .optional(),
});

export type AdminDirectIssueDocumentInput = z.infer<
  typeof adminDirectIssueDocumentSchema
>;

export const adminRevokeDocumentSchema = z.object({
  documentId: z.string().uuid("Identificador de documento inválido."),
  reason: z
    .string()
    .trim()
    .min(6, "Indica el motivo de revocación (mínimo 6 caracteres).")
    .max(500, "El motivo no puede superar los 500 caracteres."),
});

export type AdminRevokeDocumentInput = z.infer<
  typeof adminRevokeDocumentSchema
>;
