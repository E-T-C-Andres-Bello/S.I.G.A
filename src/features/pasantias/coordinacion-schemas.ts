import { z } from "zod";

export const COMPANY_SECTORS = [
  "telematica",
  "aduanas",
  "turismo",
  "administracion",
] as const;

export type CompanySector = (typeof COMPANY_SECTORS)[number];

export const COMPANY_SECTOR_LABELS: Record<CompanySector, string> = {
  telematica: "Telemática",
  aduanas: "Aduanas",
  turismo: "Turismo",
  administracion: "Administración",
};

export const PLACEMENT_STATUS_LABELS: Record<string, string> = {
  candidate: "Candidato",
  postulated: "Postulado",
  active: "En curso",
  completed: "Completada",
  cancelled: "Cancelada",
};

export const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  pending_review: "Por revisar",
  changes_requested: "Ajustes solicitados",
  approved: "Aprobada",
  rejected: "Rechazada",
};

export const createCompanySchema = z.object({
  rif: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[VEJG][0-9]{7,10}$/, "RIF inválido (ej. J301234567)."),
  businessName: z.string().trim().min(3, "Razón social obligatoria.").max(140),
  sector: z.enum(COMPANY_SECTORS),
  parishZone: z.string().trim().min(3, "Zona de Puerto Ordaz obligatoria.").max(100),
  address: z.string().trim().min(5, "Dirección obligatoria.").max(250),
  contactName: z.string().trim().min(3, "Contacto obligatorio.").max(120),
  contactEmail: z.string().trim().email("Correo inválido.").optional().or(z.literal("")),
  contactPhone: z.string().trim().max(40).optional(),
  availableSlots: z.number().int().min(0).max(50),
});

export const updateCompanySchema = createCompanySchema.extend({
  companyId: z.string().uuid("Empresa inválida."),
});

export const emitBatchInternshipDocsSchema = z.object({
  placementIds: z
    .array(z.string().uuid("Ubicación inválida."))
    .min(1, "Selecciona al menos un pasante.")
    .max(60, "Máximo 60 pasantes por lote."),
  documentType: z.enum([
    "carta_postulacion_pasantia",
    "carta_aceptacion_pasantia",
  ]),
});

export const toggleCompanySchema = z.object({
  companyId: z.string().uuid(),
  isActive: z.boolean(),
});

export const reviewProposalSchema = z.object({
  proposalId: z.string().uuid(),
  decision: z.enum(["approved", "changes_requested", "rejected"]),
  academicTutorUserId: z.string().uuid().nullable().optional(),
  adminFeedback: z.string().trim().max(500).optional(),
  aiMatchScore: z.number().min(0).max(100).nullable().optional(),
});

export const createDirectPlacementSchema = z.object({
  enrollmentId: z.string().uuid(),
  companyId: z.string().uuid(),
  academicTutorUserId: z.string().uuid(),
  companyTutorName: z.string().trim().min(3, "Nombre del tutor empresarial obligatorio.").max(120),
  companyTutorEmail: z.string().trim().email("Correo inválido.").optional().or(z.literal("")),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  aiMatchScore: z.number().min(0).max(100).nullable().optional(),
});

export const emitInternshipDocSchema = z.object({
  placementId: z.string().uuid(),
  documentType: z.enum([
    "carta_postulacion_pasantia",
    "carta_aceptacion_pasantia",
  ]),
});

export const generateMagicLinkSchema = z.object({
  placementId: z.string().uuid(),
  tutorEmail: z.string().trim().email("Ingresa un correo válido para el tutor empresarial."),
  daysValid: z.number().int().min(1).max(30).default(7),
});

export const submitMagicLinkEvaluationSchema = z.object({
  rawToken: z.string().trim().min(24).max(256),
  punctuality: z.number().int().min(1).max(4),
  technicalExecution: z.number().int().min(1).max(4),
  responsibility: z.number().int().min(1).max(4),
  teamwork: z.number().int().min(1).max(4),
  communication: z.number().int().min(1).max(4),
  observations: z.string().trim().max(1000).optional(),
});

export interface InternshipCompanyItem {
  id: string;
  rif: string;
  businessName: string;
  sector: CompanySector;
  parishZone: string;
  address: string;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  availableSlots: number;
  isActive: boolean;
  activePlacementsCount: number;
}

export interface InternshipProposalItem {
  id: string;
  enrollmentId: string;
  studentName: string;
  cedula: string;
  mencionName: string;
  companyBusinessName: string;
  companyRif: string;
  companySector: CompanySector;
  companyParishZone: string;
  companyTutorName: string;
  companyTutorEmail: string | null;
  proposedStartDate: string;
  proposedEndDate: string;
  studentNotes: string | null;
  status: "pending_review" | "changes_requested" | "approved" | "rejected";
  createdAt: string;
}

export interface InternshipPlacementItem {
  id: string;
  enrollmentId: string;
  studentName: string;
  cedula: string;
  mencionCode: string;
  mencionName: string;
  companyId: string;
  companyName: string;
  companySector: CompanySector;
  academicTutorUserId: string;
  academicTutorName: string;
  companyTutorName: string;
  companyTutorEmail: string | null;
  aiMatchScore: number | null;
  startDate: string;
  endDate: string;
  status: string;
  weeklyLogsCount: number;
  companyEvalScore: number | null;
  academicEvalScore: number | null;
}

export interface UnplacedStudentItem {
  enrollmentId: string;
  studentUserId: string;
  fullName: string;
  cedula: string;
  mencionCode: string;
  mencionName: string;
  sectionLabel: string;
  academicAverage: number | null;
}

export interface PlacementWeeklyLogItem {
  id: string;
  weekNumber: number;
  hoursLogged: number;
  activitiesSummary: string;
  tutorApproved: boolean;
  tutorComment: string | null;
  createdAt: string;
}

export interface PlacementReportItem {
  id: string;
  versionNumber: number;
  academicStatus: string;
  createdAt: string;
}

export interface PlacementEvaluationItem {
  id: string;
  evaluatorType: "company_tutor" | "academic_tutor";
  finalScore: number;
  observations: string | null;
  submittedAt: string;
}

export interface PlacementDeepDetail {
  placementId: string;
  totalApprovedHours: number;
  totalLoggedHours: number;
  weeklyLogs: PlacementWeeklyLogItem[];
  reports: PlacementReportItem[];
  evaluations: PlacementEvaluationItem[];
}

export interface TutorOptionItem {
  id: string;
  fullName: string;
}

export interface InternshipDocItem {
  id: string;
  verificationCode: string;
  documentType: string;
  studentName: string;
  issuedAt: string;
}

export interface PasantiasCoordinacionData {
  activeSchoolYearName: string | null;
  companies: InternshipCompanyItem[];
  proposals: InternshipProposalItem[];
  placements: InternshipPlacementItem[];
  unplacedStudents: UnplacedStudentItem[];
  tutors: TutorOptionItem[];
  issuedDocuments: InternshipDocItem[];
}

