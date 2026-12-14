import { z } from "zod";
import {
  isInstitutionalEmail,
  normalizeVenezuelanCedula,
} from "@/lib/validators/auth";

export const manageUserRoleSchema = z.object({
  targetUserId: z.string().uuid(),
  roleCode: z.string().trim().min(2).max(40),
  grant: z.boolean(),
  mencionId: z.string().uuid().nullable().optional(),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(30, "El teléfono no debe superar los 30 caracteres.")
  .optional()
  .nullable()
  .transform((val) => {
    const trimmed = val?.trim() ?? "";
    return trimmed.length > 0 ? trimmed : null;
  });

const optionalRecoveryEmailSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    const trimmed = val?.trim().toLowerCase() ?? "";
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (val) => val === null || z.string().email().safeParse(val).success,
    "Ingresa un correo de recuperación válido."
  );

const canonicalCedulaField = z
  .string()
  .trim()
  .min(6, "Ingresa una cédula válida (ej. V-12345678).")
  .max(16, "Cédula demasiado larga.")
  .transform((val, ctx) => {
    const normalized = normalizeVenezuelanCedula(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Formato de cédula inválido (ej. V-12345678).",
      });
      return z.NEVER;
    }
    return normalized;
  });

const institutionalEmailField = z
  .string()
  .trim()
  .toLowerCase()
  .email("Ingresa un correo institucional válido.")
  .refine(
    (email) => isInstitutionalEmail(email),
    "El correo debe pertenecer al dominio institucional @etcandresbello.org."
  );

const baseStaffIdentitySchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, "Ingresa los nombres del trabajador.")
    .max(80, "Los nombres no deben superar 80 caracteres."),
  lastName: z
    .string()
    .trim()
    .min(2, "Ingresa los apellidos del trabajador.")
    .max(80, "Los apellidos no deben superar 80 caracteres."),
  cedula: canonicalCedulaField,
  institutionalEmail: institutionalEmailField,
  phone: optionalPhoneSchema,
  recoveryEmail: optionalRecoveryEmailSchema,
});

export const createStaffMemberSchema = baseStaffIdentitySchema
  .extend({
    initialRoleCode: z
      .string()
      .trim()
      .min(2, "Selecciona un rol inicial.")
      .max(40)
      .refine(
        (code) => code !== "estudiante",
        "Los estudiantes se inscriben desde Control de Estudios."
      ),
    mencionId: z.string().uuid().nullable().optional(),
    validUntil: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vigencia inválida.")
      .nullable()
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.initialRoleCode === "coordinador_mencion" && !val.mencionId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mencionId"],
        message: "Selecciona la mención técnica asignada a la coordinación.",
      });
    }
  });

export const updateStaffMemberSchema = baseStaffIdentitySchema.extend({
  targetUserId: z.string().uuid(),
});

export const toggleStaffAccountStatusSchema = z.object({
  targetUserId: z.string().uuid(),
  status: z.enum(["active", "suspended"]),
});

export interface CatalogRoleItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

export interface StaffUserRoleAssignment {
  userRoleId: string;
  roleCode: string;
  roleName: string;
  mencionId: string | null;
  mencionName: string | null;
  validUntil: string | null;
}

export interface StaffMemberItem {
  userId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  cedula: string;
  institutionalEmail: string | null;
  recoveryEmail: string | null;
  phone: string | null;
  accessTier: string;
  isActive: boolean;
  isAccountLinked: boolean;
  roles: StaffUserRoleAssignment[];
}

export interface ImmutableAuditLogItem {
  id: string;
  targetTable: string;
  action: string;
  actorName: string;
  reason: string | null;
  newValueSummary: string;
  createdAt: string;
}

export interface NeonHealthStatus {
  databaseName: string;
  databaseSizePretty: string;
  activeSchoolYearName: string | null;
  totalAuditLogs: number;
  totalOfficialDocuments: number;
  lockedMomentosCount: number;
}

export interface RolesAuditoriaData {
  currentUserId: string;
  canMutateRoles: boolean;
  catalogRoles: CatalogRoleItem[];
  menciones: { id: string; name: string }[];
  staff: StaffMemberItem[];
  auditLogs: ImmutableAuditLogItem[];
  health: NeonHealthStatus;
}
