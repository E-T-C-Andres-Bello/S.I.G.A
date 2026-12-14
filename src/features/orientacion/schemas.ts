import { z } from "zod";

export const RECORD_CATEGORIES = [
  "acta_compromiso",
  "acuerdo_convivencia",
  "vulnerabilidad_socioeconomica",
  "seguimiento_psicopedagogico",
] as const;

export type OrientationRecordCategory = (typeof RECORD_CATEGORIES)[number];

export const RECORD_CATEGORY_LABELS: Record<OrientationRecordCategory, string> = {
  acta_compromiso: "Acta de compromiso",
  acuerdo_convivencia: "Acuerdo de convivencia",
  vulnerabilidad_socioeconomica: "Vulnerabilidad socioeconómica",
  seguimiento_psicopedagogico: "Seguimiento psicopedagógico",
};

export const RISK_LEVEL_LABELS: Record<"low" | "medium" | "high", string> = {
  low: "Bajo",
  medium: "Medio",
  high: "Alto",
};

export const RECORD_STATUS_LABELS: Record<
  "open" | "monitoring" | "closed",
  string
> = {
  open: "Abierto",
  monitoring: "En seguimiento",
  closed: "Cerrado",
};

export const createOrientationRecordSchema = z.object({
  studentUserId: z.string().uuid(),
  schoolYearId: z.string().uuid(),
  caseCode: z
    .string()
    .trim()
    .min(4, "El código del caso debe tener al menos 4 caracteres.")
    .max(32),
  recordCategory: z.enum(RECORD_CATEGORIES),
  summary: z
    .string()
    .trim()
    .min(6, "El resumen debe tener al menos 6 caracteres.")
    .max(500),
  confidentialNotes: z.string().trim().max(4000).optional(),
  riskLevel: z.enum(["low", "medium", "high"]).default("low"),
});

export const createOrientationFollowupSchema = z.object({
  orientationRecordId: z.string().uuid(),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  observations: z
    .string()
    .trim()
    .min(6, "Las observaciones deben tener al menos 6 caracteres.")
    .max(3000),
  agreements: z.string().trim().max(2000).optional(),
  nextReviewDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  newStatus: z.enum(["open", "monitoring", "closed"]),
});

export const sendCitationSchema = z.object({
  studentUserId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(4, "El asunto debe tener al menos 4 caracteres.")
    .max(120),
  body: z
    .string()
    .trim()
    .min(10, "El mensaje de citación debe ser claro (mín. 10 caracteres).")
    .max(600),
});

export const referStudentToOrientationSchema = z.object({
  studentUserId: z.string().uuid("Estudiante inválido."),
  riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
  reason: z
    .string()
    .trim()
    .min(8, "Describe brevemente el motivo de derivación (mín. 8 caracteres).")
    .max(600, "El motivo no puede exceder 600 caracteres."),
  source: z
    .enum(["analitica_bi", "coordinacion", "control_estudios", "manual"])
    .default("analitica_bi"),
});

export const resolveOrientationReferralSchema = z.object({
  referralId: z.string().uuid("Derivación inválida."),
  status: z.enum(["accepted", "dismissed"]),
  orientationRecordId: z.string().uuid().nullable().optional(),
});

export interface OrientationStudentOption {
  studentUserId: string;
  fullName: string;
  cedula: string;
  sectionLabel: string;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
}

export interface OrientationRecordSummary {
  id: string;
  studentUserId: string;
  studentName: string;
  cedula: string;
  caseCode: string;
  recordCategory: OrientationRecordCategory;
  summary: string;
  riskLevel: "low" | "medium" | "high";
  status: "open" | "monitoring" | "closed";
  createdAt: string;
  followupsCount: number;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
}

export interface OrientationFollowupItem {
  id: string;
  orientationRecordId: string;
  sessionDate: string;
  observations: string;
  agreements: string | null;
  nextReviewDate: string | null;
  recordedByName: string;
  createdAt: string;
}

export interface OrientationReferralItem {
  id: string;
  entryDate: string;
  teacherName: string;
  subjectName: string;
  sectionLabel: string;
  topicCovered: string;
  classroomIncidents: string | null;
}

export interface AdminOrientationReferralItem {
  id: string;
  studentUserId: string;
  studentName: string;
  cedula: string;
  sectionLabel: string;
  referredByName: string;
  source: "analitica_bi" | "coordinacion" | "control_estudios" | "manual";
  riskLevel: "low" | "medium" | "high";
  reason: string;
  status: "pending" | "accepted" | "dismissed";
  orientationRecordId: string | null;
  createdAt: string;
}

export interface OrientacionDashboardData {
  activeSchoolYearId: string | null;
  activeSchoolYearName: string | null;
  students: OrientationStudentOption[];
  records: OrientationRecordSummary[];
  followups: OrientationFollowupItem[];
  referrals: OrientationReferralItem[];
  adminReferrals: AdminOrientationReferralItem[];
}

