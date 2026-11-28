import { z } from "zod";
import type { StudentRequestType } from "./student-portal";

const TRAMITE_FEE_REQUEST_TYPES = [
  "constancia_estudio",
  "constancia_inscripcion",
  "solvencia",
  "revision_notas",
  "activacion_workspace",
] as const satisfies readonly StudentRequestType[];

export const TRAMITE_PAYMENT_METHODS = [
  "exempt",
  "pago_movil",
  "transferencia",
  "taquilla",
  "exoneracion",
] as const;

export type TramitePaymentMethod = (typeof TRAMITE_PAYMENT_METHODS)[number];

export const STUDENT_SELECTABLE_PAYMENT_METHODS = [
  "pago_movil",
  "transferencia",
  "taquilla",
  "exoneracion",
] as const;

export type StudentSelectablePaymentMethod =
  (typeof STUDENT_SELECTABLE_PAYMENT_METHODS)[number];

export const TRAMITE_PAYMENT_STATUSES = [
  "not_required",
  "pending_verification",
  "pending_cashier",
  "verified",
  "exonerated",
  "rejected",
] as const;

export type TramitePaymentStatus = (typeof TRAMITE_PAYMENT_STATUSES)[number];

export const ADMIN_PAYMENT_DECISIONS = [
  "verified",
  "exonerated",
  "rejected",
] as const;

export type AdminPaymentDecision = (typeof ADMIN_PAYMENT_DECISIONS)[number];

export const TRAMITE_PAYMENT_METHOD_LABELS: Record<
  TramitePaymentMethod,
  string
> = {
  exempt: "Sin arancel (Gratuito)",
  pago_movil: "Pago Móvil",
  transferencia: "Transferencia bancaria",
  taquilla: "Pago presencial en taquilla",
  exoneracion: "Solicitud de exoneración",
};

export const TRAMITE_PAYMENT_STATUS_LABELS: Record<
  TramitePaymentStatus,
  string
> = {
  not_required: "Gratuito",
  pending_verification: "Pago por verificar",
  pending_cashier: "Pendiente en taquilla",
  verified: "Pago verificado",
  exonerated: "Exonerado",
  rejected: "Pago rechazado",
};

export const VENEZUELAN_BANKS = [
  "Banco de Venezuela (0102)",
  "Banesco (0134)",
  "Mercantil (0105)",
  "BBVA Provincial (0108)",
  "BNC - Banco Nacional de Crédito (0191)",
  "Bancamiga (0172)",
  "Banco del Tesoro (0163)",
  "Banco Digital de los Trabajadores / Bicentenario (0175)",
  "Bancaribe (0114)",
  "Banco Exterior (0115)",
  "Banco Plaza (0138)",
  "Banco Fondo Común - BFC (0151)",
  "Banplus (0174)",
  "Otro banco nacional",
] as const;

export const TRAMITE_RECEIPT_KEY_REGEX =
  /^tramites-receipts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

export const MAX_TRAMITE_RECEIPT_BYTES = 512 * 1024;

export interface TramiteFeeConfigItem {
  requestType: StudentRequestType;
  amountBs: number;
  isActive: boolean;
  notes: string | null;
  updatedAt: string | null;
  updatedByName?: string | null;
}

export interface InstitutionPaymentSettings {
  pagoMovilBank: string | null;
  pagoMovilPhone: string | null;
  pagoMovilRifOrCi: string | null;
  accountHolderName: string | null;
  transferAccountNumber: string | null;
  cashierInstructions: string | null;
  allowExonerationRequest: boolean;
  updatedAt: string | null;
  updatedByName?: string | null;
}

export interface StudentRequestPaymentInfo {
  feeAmountBs: number;
  method: TramitePaymentMethod;
  status: TramitePaymentStatus;
  bank: string | null;
  reference: string | null;
  date: string | null;
  hasReceipt: boolean;
  note: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
}

/**
 * Formatea un monto numérico en Bolívares con separador de miles y 2 decimales
 * al estilo venezolano (`Bs. 500,00`).
 */
export function formatBsAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const fixed = safe.toFixed(2);
  const [intPart, decPart] = fixed.split(".");
  const withThousands = (intPart ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `Bs. ${withThousands},${decPart ?? "00"}`;
}

/**
 * Devuelve la fecha actual (`YYYY-MM-DD`) en zona horaria de Venezuela (UTC-4).
 */
export function getCaracasTodayIsoDate(now: Date = new Date()): string {
  const caracasMs = now.getTime() - 4 * 3_600_000;
  const dt = new Date(caracasMs);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidIsoCalendarDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function normalizePaymentReference(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}

export function isValidPaymentDateWindow(
  isoDate: string,
  todayIso: string = getCaracasTodayIsoDate()
): { valid: true } | { valid: false; reason: string } {
  if (!isValidIsoCalendarDate(isoDate)) {
    return { valid: false, reason: "Ingresa una fecha de pago válida." };
  }
  if (isoDate > todayIso) {
    return {
      valid: false,
      reason: "La fecha de pago no puede ser posterior al día de hoy.",
    };
  }
  const paymentMs = Date.parse(`${isoDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const diffDays = (todayMs - paymentMs) / 86_400_000;
  if (diffDays > 90) {
    return {
      valid: false,
      reason: "La fecha de pago no puede tener más de 90 días de antigüedad.",
    };
  }
  return { valid: true };
}

export const studentRequestPaymentSchema = z
  .object({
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

    // Pago Móvil o Transferencia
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

export type StudentRequestPaymentInput = z.input<
  typeof studentRequestPaymentSchema
>;
export type StudentRequestPaymentParsed = z.output<
  typeof studentRequestPaymentSchema
>;

/**
 * Determina si aprobar una solicitud exige seleccionar una decisión de
 * conciliación de arancel (`verified` o `exonerated`).
 */
export function requiresAdminPaymentDecision(params: {
  feeAmountBs: number;
  currentPaymentStatus: TramitePaymentStatus;
  nextStatus: string;
}): boolean {
  if (params.nextStatus !== "approved") return false;
  if (!(params.feeAmountBs > 0)) return false;
  return (
    params.currentPaymentStatus !== "verified" &&
    params.currentPaymentStatus !== "exonerated"
  );
}

const optionalTrimmedText = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} no puede superar los ${maxLen} caracteres.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const adminFeeConfigItemSchema = z.object({
  requestType: z.enum(TRAMITE_FEE_REQUEST_TYPES),
  amountBs: z.coerce
    .number()
    .refine((n) => Number.isFinite(n), "Ingresa un monto numérico válido.")
    .min(0, "El arancel no puede ser negativo.")
    .max(100_000_000, "El monto excede el máximo permitido.")
    .transform((n) => Math.round(n * 100) / 100),
  isActive: z.boolean().default(true),
  notes: optionalTrimmedText(300, "La nota del arancel"),
});

export const adminPaymentSettingsSchema = z.object({
  pagoMovilBank: optionalTrimmedText(120, "El banco de Pago Móvil"),
  pagoMovilPhone: z
    .string()
    .trim()
    .max(30, "El teléfono de Pago Móvil es demasiado largo.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .refine(
      (v) =>
        v === null ||
        v === undefined ||
        /^[+0-9()\-\s]{7,24}$/.test(v),
      "Ingresa un número telefónico válido para Pago Móvil (ej. 0414-1234567)."
    ),
  pagoMovilRifOrCi: z
    .string()
    .trim()
    .toUpperCase()
    .max(30, "El RIF o cédula es demasiado largo.")
    .transform((v) => {
      const cleaned = v.replace(/[.\s]+/g, "");
      return cleaned === "" ? null : cleaned;
    })
    .nullable()
    .optional()
    .refine(
      (v) =>
        v === null ||
        v === undefined ||
        /^[VEJG]-?[0-9]{5,12}(-?[0-9])?$/.test(v),
      "Ingresa un RIF o cédula válido (ej. G-20001234-5 o V-12345678)."
    ),
  accountHolderName: optionalTrimmedText(160, "El nombre del titular"),
  transferAccountNumber: z
    .string()
    .trim()
    .max(40, "El número de cuenta bancaria es demasiado largo.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .refine(
      (v) =>
        v === null ||
        v === undefined ||
        /^[0-9\s-]{16,30}$/.test(v),
      "Ingresa un número de cuenta venezolana válido (20 dígitos)."
    ),
  cashierInstructions: optionalTrimmedText(
    600,
    "Las instrucciones de pago en taquilla"
  ),
  allowExonerationRequest: z.boolean(),
});

export const adminSaveFeeConfigSchema = z.object({
  fees: z
    .array(adminFeeConfigItemSchema)
    .min(1, "Debe configurarse al menos un tipo de trámite.")
    .max(10, "Se excedió la cantidad de tipos de trámite permitidos."),
  paymentSettings: adminPaymentSettingsSchema,
});

export type AdminSaveFeeConfigInput = z.input<typeof adminSaveFeeConfigSchema>;
export type AdminSaveFeeConfigParsed = z.output<
  typeof adminSaveFeeConfigSchema
>;

export function getDefaultTramiteFeeConfigs(): TramiteFeeConfigItem[] {
  return [
    {
      requestType: "constancia_estudio",
      amountBs: 500,
      isActive: true,
      notes: "Arancel administrativo para emisión de constancia de estudio.",
      updatedAt: null,
    },
    {
      requestType: "constancia_inscripcion",
      amountBs: 500,
      isActive: true,
      notes: "Arancel administrativo para emisión de constancia de inscripción.",
      updatedAt: null,
    },
    {
      requestType: "solvencia",
      amountBs: 500,
      isActive: true,
      notes: "Arancel administrativo para emisión de solvencia institucional.",
      updatedAt: null,
    },
    {
      requestType: "revision_notas",
      amountBs: 0,
      isActive: true,
      notes: "Trámite académico exento de arancel.",
      updatedAt: null,
    },
    {
      requestType: "activacion_workspace",
      amountBs: 0,
      isActive: true,
      notes: "Activación de cuenta institucional sin costo.",
      updatedAt: null,
    },
  ];
}

export function getDefaultInstitutionPaymentSettings(): InstitutionPaymentSettings {
  return {
    pagoMovilBank: null,
    pagoMovilPhone: null,
    pagoMovilRifOrCi: null,
    accountHolderName:
      'E.T.C. "Andrés Bello" — Administración / Control de Estudios',
    transferAccountNumber: null,
    cashierInstructions:
      "También puedes cancelar presencialmente en la taquilla de Control de Estudios (lunes a viernes en horario escolar) indicando el numero de tu cedula.",
    allowExonerationRequest: true,
    updatedAt: null,
  };
}
