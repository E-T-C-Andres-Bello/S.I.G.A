import { z } from "zod";
import { isInstitutionalEmail } from "./auth";
import {
  TRAMITE_PAYMENT_METHODS,
  TRAMITE_RECEIPT_KEY_REGEX,
  isValidPaymentDateWindow,
  normalizePaymentReference,
} from "./tramites-aranceles";

export const STUDENT_REQUEST_TYPES = [
  "constancia_estudio",
  "constancia_inscripcion",
  "solvencia",
  "revision_notas",
  "activacion_workspace",
] as const;

export type StudentRequestType = (typeof STUDENT_REQUEST_TYPES)[number];

export const STUDENT_REQUEST_STATUSES = [
  "pending",
  "in_review",
  "approved",
  "rejected",
  "delivered",
] as const;

export type StudentRequestStatus = (typeof STUDENT_REQUEST_STATUSES)[number];

export const STUDENT_REQUEST_LABELS: Record<StudentRequestType, string> = {
  constancia_estudio: "Constancia de Estudio",
  constancia_inscripcion: "Constancia de Inscripción",
  solvencia: "Solvencia Institucional",
  revision_notas: "Revisión Formal de Calificación",
  activacion_workspace: "Activación de Cuenta @etcandresbello.org",
};

export const STUDENT_REQUEST_STATUS_LABELS: Record<StudentRequestStatus, string> = {
  pending: "Pendiente",
  in_review: "En revisión",
  approved: "Aprobada",
  rejected: "Rechazada",
  delivered: "Entregada",
};

export const OFFICIAL_DOCUMENT_TYPE_LABELS: Record<string, string> = {
  boletin_momento: "Boletín de Momento Pedagógico",
  constancia_estudio: "Constancia de Estudio",
  constancia_inscripcion: "Constancia de Inscripción",
  certificacion_notas: "Certificación de Calificaciones",
  carta_postulacion_pasantia: "Carta de Postulación de Pasantías",
  carta_aceptacion_pasantia: "Carta de Aceptación de Pasantías",
  solvencia_institucional: "Solvencia Institucional",
  portafolio_tecnico: "Portafolio Técnico y Hoja de Vida Verificada",
};

export const STUDENT_REQUEST_COOLDOWN_DAYS = 30;
const COOLDOWN_WINDOW_MS = STUDENT_REQUEST_COOLDOWN_DAYS * 86_400_000;

export const COOLDOWN_REQUEST_TO_DOCUMENT_TYPE: Partial<
  Record<StudentRequestType, string>
> = {
  constancia_estudio: "constancia_estudio",
  constancia_inscripcion: "constancia_inscripcion",
  solvencia: "solvencia_institucional",
};

/**
 * Tipos de trámite visibles para el estudiante según el estado de su cuenta.
 * Si la cuenta institucional `@etcandresbello.org` ya está verificada, se oculta
 * y bloquea `activacion_workspace`.
 */
export function getAvailableStudentRequestTypes(
  accessTier: "provisional_cedula" | "verified_workspace" | "suspended"
): StudentRequestType[] {
  if (accessTier === "verified_workspace") {
    return STUDENT_REQUEST_TYPES.filter((t) => t !== "activacion_workspace");
  }
  if (accessTier === "provisional_cedula") {
    return ["activacion_workspace"];
  }
  return [];
}

export interface StudentRequestCooldownStatus {
  blocked: boolean;
  remainingDays: number;
  lastIssuedAt: string | null;
  nextAvailableAt: string | null;
}

/**
 * Evalúa la ventana anti-abuso de 30 días para constancias y solvencias.
 * No bloquea solicitudes rechazadas, documentos revocados ni revisiones de notas.
 */
export function evaluateStudentRequestCooldown(params: {
  requestType: StudentRequestType;
  requests: ReadonlyArray<{
    requestType: StudentRequestType;
    status: StudentRequestStatus;
    createdAt: string;
    resolvedAt: string | null;
    officialDocumentId: string | null;
  }>;
  officialDocuments: ReadonlyArray<{
    id: string;
    documentType: string;
    status: "valid" | "revoked";
    issuedAt: string;
  }>;
  nowMs?: number;
}): StudentRequestCooldownStatus {
  const matchingDocType = COOLDOWN_REQUEST_TO_DOCUMENT_TYPE[params.requestType];
  if (!matchingDocType) {
    return {
      blocked: false,
      remainingDays: 0,
      lastIssuedAt: null,
      nextAvailableAt: null,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const docStatusById = new Map<string, "valid" | "revoked">();
  let latestMs = -Infinity;

  for (const doc of params.officialDocuments) {
    docStatusById.set(doc.id, doc.status);
    if (doc.documentType === matchingDocType && doc.status === "valid") {
      const ts = Date.parse(doc.issuedAt);
      if (Number.isFinite(ts) && ts > latestMs) {
        latestMs = ts;
      }
    }
  }

  for (const req of params.requests) {
    if (
      req.requestType !== params.requestType ||
      (req.status !== "approved" && req.status !== "delivered")
    ) {
      continue;
    }
    if (
      req.officialDocumentId &&
      docStatusById.get(req.officialDocumentId) === "revoked"
    ) {
      continue;
    }
    const ts = Date.parse(req.resolvedAt ?? req.createdAt);
    if (Number.isFinite(ts) && ts > latestMs) {
      latestMs = ts;
    }
  }

  if (!Number.isFinite(latestMs)) {
    return {
      blocked: false,
      remainingDays: 0,
      lastIssuedAt: null,
      nextAvailableAt: null,
    };
  }

  const nextAvailableMs = latestMs + COOLDOWN_WINDOW_MS;
  if (nextAvailableMs <= nowMs) {
    return {
      blocked: false,
      remainingDays: 0,
      lastIssuedAt: new Date(latestMs).toISOString(),
      nextAvailableAt: null,
    };
  }

  const remainingDays = Math.max(
    1,
    Math.ceil((nextAvailableMs - nowMs) / 86_400_000)
  );

  return {
    blocked: true,
    remainingDays,
    lastIssuedAt: new Date(latestMs).toISOString(),
    nextAvailableAt: new Date(nextAvailableMs).toISOString(),
  };
}

export const recoveryEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Ingresa un correo electrónico válido (ej. estudiante@correo.com).")
  .max(160, "El correo es demasiado largo.")
  .refine(
    (email) => !isInstitutionalEmail(email),
    "Usa un correo personal de respaldo distinto a @etcandresbello.org."
  );

export const studentRequestCreateSchema = z
  .object({
    requestType: z.enum(STUDENT_REQUEST_TYPES),
    reason: z
      .string()
      .trim()
      .max(600, "El detalle no puede exceder los 600 caracteres.")
      .optional(),
    clientRequestId: z.string().uuid().optional(),
    paymentMethod: z.enum(TRAMITE_PAYMENT_METHODS).optional(),
    paymentBank: z
      .string()
      .trim()
      .max(120, "El nombre del banco es demasiado largo.")
      .optional(),
    paymentReference: z
      .string()
      .trim()
      .transform((v) => (v ? normalizePaymentReference(v) : undefined))
      .optional(),
    paymentDate: z.string().trim().optional(),
    paymentReceiptKey: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || TRAMITE_RECEIPT_KEY_REGEX.test(v),
        "El comprobante adjunto no tiene un identificador válido."
      )
      .transform((v) => (v === "" ? undefined : v))
      .optional(),
    paymentNote: z
      .string()
      .trim()
      .max(600, "La nota de pago o exoneración no puede superar los 600 caracteres.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.requestType === "revision_notas" &&
      (!data.reason || data.reason.trim().length < 10)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message:
          "Indica la asignatura, evaluación y motivo de revisión (mínimo 10 caracteres).",
      });
    }

    const method = data.paymentMethod;
    if (!method || method === "exempt" || method === "taquilla") {
      return;
    }

    if (method === "exoneracion") {
      const note = data.paymentNote?.trim() ?? "";
      if (note.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["paymentNote"],
          message:
            "Explica brevemente el motivo de tu solicitud de exoneración (mínimo 10 caracteres).",
        });
      }
      return;
    }

    const bank = data.paymentBank?.trim() ?? "";
    if (bank.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentBank"],
        message: "Selecciona o indica el banco emisor del pago.",
      });
    }

    const ref = data.paymentReference?.trim() ?? "";
    if (!/^[A-Z0-9-]{6,16}$/.test(ref)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentReference"],
        message:
          "Ingresa un número de referencia válido (entre 6 y 16 dígitos o caracteres).",
      });
    }

    const dateStr = data.paymentDate?.trim() ?? "";
    if (!dateStr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentDate"],
        message: "Indica la fecha en la que realizaste el pago.",
      });
    } else {
      const dateCheck = isValidPaymentDateWindow(dateStr);
      if (!dateCheck.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["paymentDate"],
          message: dateCheck.reason,
        });
      }
    }
  });

export const verificationCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^SIGA-[A-Z0-9-]{6,32}$/,
    "Código inválido. Debe iniciar con SIGA- seguido de al menos 6 caracteres alfanuméricos."
  );

const optionalPhoneSchema = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine(
    (v) => v === null || (v.length >= 7 && v.length <= 24 && /^[+0-9()\-\s]+$/.test(v)),
    "Ingresa un número de teléfono válido (ej. 0414-1234567 o +58 414 1234567)."
  );

export function normalizeEmergencyCedula(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^VEJ0-9]/g, "");
  if (/^[0-9]{6,9}$/.test(cleaned)) {
    return `V${cleaned}`;
  }
  return cleaned;
}

export const studentProfileContactSchema = z.object({
  phone: optionalPhoneSchema,
  recoveryEmail: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .refine(
      (v) => v === null || recoveryEmailSchema.safeParse(v).success,
      "Usa un correo personal válido distinto a @etcandresbello.org."
    ),
  emergencyContactName: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .refine(
      (v) => v === null || (v.length >= 3 && v.length <= 120),
      "El nombre del contacto de emergencia debe tener entre 3 y 120 caracteres."
    ),
  emergencyContactCedula: z
    .string()
    .trim()
    .transform((v) => {
      const normalized = normalizeEmergencyCedula(v);
      return normalized === "" ? null : normalized;
    })
    .nullable()
    .refine(
      (v) => v === null || /^[VEJ][0-9]{6,9}$/.test(v),
      "La cédula del contacto de emergencia debe tener formato válido (ej. V-12345678)."
    ),
  emergencyContactPhone: optionalPhoneSchema,
  emergencyContactRelationship: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .refine(
      (v) => v === null || v.length <= 60,
      "El parentesco no puede superar los 60 caracteres."
    ),
});

export type StudentProfileContactInput = z.input<typeof studentProfileContactSchema>;
export type StudentProfileContactParsed = z.output<typeof studentProfileContactSchema>;

export function isAllowedInstitutionalStorageUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  const configuredOrigins = [
    process.env.NEON_STORAGE_PUBLIC_BASE_URL,
    process.env.AWS_ENDPOINT_URL_S3,
    process.env.NEON_STORAGE_ENDPOINT,
    process.env.NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL,
  ];

  for (const candidate of configuredOrigins) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      const allowedHost = new URL(trimmed).hostname.toLowerCase();
      if (host === allowedHost) return true;
    } catch {
      // ignore invalid env value
    }
  }

  return host.endsWith(".neon.tech") || host.endsWith(".r2.cloudflarestorage.com");
}

export const studentAvatarUrlSchema = z
  .string()
  .trim()
  .max(512, "La dirección de la fotografía excede el límite permitido.")
  .regex(
    /^https:\/\/[a-z0-9.-]+\/[a-z0-9/_.-]*\/[0-9a-f-]{36}\/avatar\.webp(\?v=[0-9]{1,16})?$/i,
    "La fotografía debe estar alojada en el repositorio institucional en formato WebP."
  )
  .refine(
    isAllowedInstitutionalStorageUrl,
    "La fotografía debe provenir del almacenamiento institucional autorizado."
  )
  .nullable();

export const studentPasswordChangeSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "La nueva contraseña debe tener al menos 8 caracteres.")
      .max(72, "La contraseña no puede superar los 72 caracteres.")
      .refine(
        (v) => /[A-Z]/.test(v) && /[a-z]/.test(v) && /[0-9]/.test(v),
        "Incluye al menos una letra mayúscula, una minúscula y un número."
      ),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contraseñas no coinciden.",
  });

export type StudentPasswordChangeInput = z.infer<typeof studentPasswordChangeSchema>;

export type StudentRequestCreateInput = z.infer<typeof studentRequestCreateSchema>;

export const QA_STUDENT_EMAIL = "estudiante@etcandresbello.org";
export const QA_STUDENT_CEDULA = "V99999996";

/**
 * Regla de visibilidad de la barra QA estudiantil:
 * solo fuera de producción y únicamente para la cuenta sintética `estudiante@etcandresbello.org`.
 */
export function isQaStudentSandboxProfile(
  params: {
    primaryRole: string;
    cedula: string;
    institutionalEmail: string | null;
    authEmail?: string | null;
  },
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  if (nodeEnv === "production") {
    return false;
  }

  if (params.primaryRole !== "estudiante") {
    return false;
  }

  if (params.cedula !== QA_STUDENT_CEDULA) {
    return false;
  }

  const instEmail = params.institutionalEmail?.trim().toLowerCase();
  const sessionEmail = params.authEmail?.trim().toLowerCase();

  return instEmail === QA_STUDENT_EMAIL || sessionEmail === QA_STUDENT_EMAIL;
}
