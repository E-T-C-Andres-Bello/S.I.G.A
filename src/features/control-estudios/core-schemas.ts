import { z } from "zod";

export const createSchoolYearSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, "El código debe tener al menos 4 caracteres.")
    .max(24),
  name: z
    .string()
    .trim()
    .min(4, "El nombre debe tener al menos 4 caracteres.")
    .max(80),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de inicio inválida."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de cierre inválida."),
});

export const schoolYearActionSchema = z.object({
  action: z.enum(["activate", "close"]),
  schoolYearId: z.string().uuid(),
});

export const momentoStatusSchema = z.object({
  momentoId: z.string().uuid(),
  newStatus: z.enum(["scheduled", "open", "locked", "closed"]),
  reason: z.string().trim().max(300).optional(),
});

export const createSectionSchema = z.object({
  schoolYearId: z.string().uuid(),
  mencionId: z.string().uuid(),
  gradeYear: z.number().int().min(1).max(6),
  sectionLetter: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{1,3}$/, "La sección debe ser 1 a 3 letras (ej. A)."),
  capacity: z.number().int().min(1).max(80),
});

export const updateSectionSchema = z.object({
  sectionId: z.string().uuid(),
  sectionLetter: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{1,3}$/, "La sección debe ser 1 a 3 letras (ej. A)."),
  capacity: z.number().int().min(1).max(80),
  deactivate: z.boolean().default(false),
});

export const assignTeacherSchema = z.object({
  schoolYearId: z.string().uuid(),
  sectionId: z.string().uuid(),
  curriculumSubjectId: z.string().uuid(),
  teacherUserId: z.string().uuid(),
});

export const manageTeacherAssignmentSchema = z
  .object({
    assignmentId: z.string().uuid(),
    action: z.enum(["reassign", "deactivate"]),
    newTeacherUserId: z.string().uuid().nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === "reassign" && !val.newTeacherUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newTeacherUserId"],
        message: "Selecciona el nuevo docente titular.",
      });
    }
  });

export const updateEnrollmentAdminSchema = z.object({
  enrollmentId: z.string().uuid(),
  newSectionId: z.string().uuid().nullable().optional(),
  enrollmentStatus: z
    .enum(["pre_enrolled", "active", "promoted", "withdrawn", "graduated"])
    .optional(),
  emergencyContactName: z.string().trim().max(120).optional().nullable(),
  emergencyContactCedula: z.string().trim().max(20).optional().nullable(),
  emergencyContactPhone: z.string().trim().max(40).optional().nullable(),
  emergencyContactRelationship: z.string().trim().max(60).optional().nullable(),
  reason: z.string().trim().max(300).optional().nullable(),
});

export const DOSSIER_DOC_TYPE_LIST = [
  "birth_certificate",
  "cedula",
  "grade_certification",
  "photo",
  "other",
  "medical_note",
] as const;

export const upsertDossierChecklistSchema = z.object({
  studentUserId: z.string().uuid(),
  documentType: z.enum(DOSSIER_DOC_TYPE_LIST),
  verified: z.boolean().default(true),
  remove: z.boolean().default(false),
});

export const enrollStudentSchema = z.object({
  schoolYearId: z.string().uuid(),
  sectionId: z.string().uuid(),
  cedula: z
    .string()
    .trim()
    .min(6, "Ingresa una cédula válida.")
    .max(16),
  firstName: z.string().trim().min(2, "Nombre obligatorio.").max(80),
  lastName: z.string().trim().min(2, "Apellido obligatorio.").max(80),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  enrollmentType: z.enum(["regular", "new_entry", "transfer_equivalence"]),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(40).optional(),
  emergencyContactRelationship: z.string().trim().max(60).optional(),
  ocrMetadata: z.record(z.string(), z.unknown()).optional(),
});

export const toggleStudentAccessSchema = z.object({
  studentUserId: z.string().uuid(),
  accessTier: z.enum(["provisional_cedula", "verified_workspace", "suspended"]),
});

export const batchPromoteSchema = z.object({
  sourceSectionId: z.string().uuid(),
  targetSchoolYearId: z.string().uuid(),
  targetSectionId: z.string().uuid().nullable().optional(),
  enrollmentIds: z.array(z.string().uuid()).min(1, "Selecciona al menos un estudiante."),
  graduateMode: z.boolean().default(false),
});

export const controlEstudiosGradeSchema = z.object({
  enrollmentId: z.string().uuid(),
  curriculumSubjectId: z.string().uuid(),
  momentoId: z.string().uuid(),
  finalNumeric: z.number().int().min(1).max(20).nullable().optional(),
  finalLiteral: z.enum(["A", "B", "C", "D", "E"]).nullable().optional(),
  reason: z.string().trim().min(4, "Indica el motivo del registro o ajuste.").max(300),
});

export const pendingAttemptSchema = z.object({
  studentUserId: z.string().uuid(),
  schoolYearId: z.string().uuid(),
  curriculumSubjectId: z.string().uuid(),
  attemptNumber: z.number().int().min(1).max(4),
  finalNumeric: z.number().int().min(1).max(20),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const ocrDocumentRequestSchema = z.object({
  imageBase64: z.string().min(40, "Imagen inválida o vacía."),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  documentKind: z.enum(["cedula", "partida_nacimiento", "boletin_previo"]),
});

export const ocrExtractedResultSchema = z.object({
  readable: z.boolean(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  cedula: z.string().nullable().optional(),
  birthDate: z.string().nullable().optional(),
  previousGradeYear: z.number().int().min(1).max(6).nullable().optional(),
  notesSummary: z.string().nullable().optional(),
});

export type OcrExtractedResult = z.infer<typeof ocrExtractedResultSchema>;

export interface SchoolYearItem {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
}

export interface MomentoItem {
  id: string;
  schoolYearId: string;
  momentNumber: 1 | 2 | 3;
  name: string;
  startDate: string;
  endDate: string;
  status: "scheduled" | "open" | "locked" | "closed";
}

export interface SectionItem {
  id: string;
  schoolYearId: string;
  mencionId: string;
  mencionName: string;
  gradeYear: number;
  sectionLetter: string;
  capacity: number;
  enrolledCount: number;
}

export interface TeacherAssignmentItem {
  id: string;
  sectionId: string;
  sectionLabel: string;
  subjectName: string;
  teacherUserId: string;
  teacherName: string;
}

export interface TeacherOption {
  id: string;
  fullName: string;
  cedula: string;
}

export interface CurriculumSubjectOption {
  id: string;
  mencionId: string;
  mencionName: string;
  gradeYear: number;
  subjectName: string;
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
}

export interface StudentDossierItem {
  id: string;
  documentType: (typeof DOSSIER_DOC_TYPE_LIST)[number];
  storagePath: string;
  hasDigitalFile: boolean;
  verified: boolean;
  createdAt: string;
}

export interface EnrolledStudentItem {
  enrollmentId: string;
  studentUserId: string;
  fullName: string;
  cedula: string;
  accessTier: "provisional_cedula" | "verified_workspace" | "suspended";
  institutionalEmail: string | null;
  sectionId: string;
  sectionLabel: string;
  gradeYear: number;
  mencionName: string;
  enrollmentStatus: string;
  enrollmentType: string;
  emergencyContactName: string | null;
  emergencyContactCedula: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
  dossierDocs: StudentDossierItem[];
}

export interface ControlEstudiosEstructuraData {
  schoolYears: SchoolYearItem[];
  activeSchoolYear: SchoolYearItem | null;
  momentos: MomentoItem[];
  menciones: { id: string; code: string; name: string }[];
  sections: SectionItem[];
  assignments: TeacherAssignmentItem[];
  teachers: TeacherOption[];
  curriculumSubjects: CurriculumSubjectOption[];
}

export interface ControlEstudiosInscripcionesData {
  schoolYears: SchoolYearItem[];
  activeSchoolYear: SchoolYearItem | null;
  sections: SectionItem[];
  students: EnrolledStudentItem[];
}

export interface GradeSheetRow {
  enrollmentId: string;
  studentUserId: string;
  fullName: string;
  cedula: string;
  finalNumeric: number | null;
  finalLiteral: "A" | "B" | "C" | "D" | "E" | null;
}

export interface PendingAttemptItem {
  id: string;
  studentUserId: string;
  studentName: string;
  cedula: string;
  subjectName: string;
  attemptNumber: number;
  finalNumeric: number;
  passed: boolean;
  examDate: string;
}

export interface AuditLogItem {
  id: string;
  targetTable: string;
  action: string;
  actorName: string;
  reason: string | null;
  createdAt: string;
}

export interface ControlEstudiosNotasData {
  activeSchoolYear: SchoolYearItem | null;
  momentos: MomentoItem[];
  sections: SectionItem[];
  curriculumSubjects: CurriculumSubjectOption[];
  selectedSectionId: string | null;
  selectedMomentoId: string | null;
  selectedCurriculumSubjectId: string | null;
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
  gradeRows: GradeSheetRow[];
  pendingAttempts: PendingAttemptItem[];
  recentAuditLogs: AuditLogItem[];
}

