import { z } from "zod";

export const INTERNSHIP_TARGET_HOURS = 1440;
export const MAX_INTERNSHIP_PDF_BYTES = 25 * 1024 * 1024;
export const MAX_INTERNSHIP_EXTRACTED_CHARS = 35_000;

export const INTERNSHIP_REPORT_KEY_REGEX =
  /^pasantias\/[0-9a-f-]{36}\/v[0-9]+-[0-9a-f-]{36}\.pdf$/i;

export const INTERNSHIP_SECTORS = [
  "telematica",
  "aduanas",
  "turismo",
  "administracion",
] as const;
export type InternshipSector = (typeof INTERNSHIP_SECTORS)[number];

export const INTERNSHIP_SECTOR_LABELS: Record<InternshipSector, string> = {
  telematica: "Telemática / TI",
  aduanas: "Aduana y Comercio Exterior",
  turismo: "Turismo y Hospitalidad",
  administracion: "Administración y Servicios",
};

export const INTERNSHIP_PLACEMENT_STATUS_LABELS: Record<string, string> = {
  candidate: "Candidato en postulación",
  postulated: "Postulado en empresa",
  active: "Práctica Profesional activa",
  completed: "Práctica Profesional culminada",
  cancelled: "Asignación cancelada",
};

export const INTERNSHIP_REPORT_STATUS_LABELS: Record<string, string> = {
  draft: "Borrador cargado",
  ai_reviewed: "Revisado con IA normativa",
  submitted: "Enviado al tutor académico",
  approved: "Aprobado por tutor",
  changes_requested: "Con observaciones por corregir",
};

export const INTERNSHIP_PROPOSAL_STATUS_LABELS: Record<string, string> = {
  pending_review: "En revisión por Coordinación",
  changes_requested: "Requiere ajustes",
  approved: "Aprobada y formalizada",
  rejected: "No aprobada",
};

export function normalizeVenezuelanRif(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const optionalEmailField = z
  .string()
  .trim()
  .max(160)
  .optional()
  .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
  .refine(
    (v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Ingresa un correo electrónico válido."
  );

const optionalPhoneField = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

export const companyProposalSchema = z
  .object({
    mode: z.enum(["directory", "custom"]),
    existingCompanyId: z.string().uuid().nullable().optional().default(null),
    companyBusinessName: z.string().trim().max(160).optional().default(""),
    companyRif: z
      .string()
      .trim()
      .max(20)
      .optional()
      .default("")
      .transform((v) => normalizeVenezuelanRif(v)),
    companySector: z.enum(INTERNSHIP_SECTORS).optional().default("telematica"),
    companyParishZone: z.string().trim().max(120).optional().default(""),
    companyAddress: z.string().trim().max(300).optional().default(""),
    companyContactName: z.string().trim().max(140).optional().default(""),
    companyContactEmail: optionalEmailField,
    companyContactPhone: optionalPhoneField,
    departmentName: z
      .string()
      .trim()
      .min(2, "Indica el departamento o área de trabajo.")
      .max(140, "El nombre del departamento no puede exceder 140 caracteres."),
    companyTutorName: z
      .string()
      .trim()
      .min(3, "Indica el nombre completo del tutor empresarial.")
      .max(140, "El nombre del tutor no puede exceder 140 caracteres."),
    companyTutorRole: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    companyTutorEmail: optionalEmailField,
    companyTutorPhone: optionalPhoneField,
    proposedStartDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Selecciona una fecha tentativa de inicio."),
    proposedEndDate: z
      .string()
      .regex(
        /^\d{4}-\d{2}-\d{2}$/,
        "Selecciona una fecha tentativa de culminación."
      ),
    studentNotes: z
      .string()
      .trim()
      .max(800, "Las notas adicionales no pueden superar los 800 caracteres.")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((val, ctx) => {
    if (val.proposedEndDate < val.proposedStartDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["proposedEndDate"],
        message: "La fecha de culminación debe ser posterior a la de inicio.",
      });
    }

    if (val.mode === "directory") {
      if (!val.existingCompanyId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["existingCompanyId"],
          message: "Selecciona una empresa del directorio conveniado.",
        });
      }
      return;
    }

    if (val.companyBusinessName.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyBusinessName"],
        message: "Indica la razón social completa de la empresa.",
      });
    }
    if (!/^[VEJG][0-9]{7,10}$/.test(val.companyRif)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyRif"],
        message: "El RIF debe iniciar con J, G, V o E seguido de 7 a 10 dígitos (ej. J-301234567).",
      });
    }
    if (val.companyParishZone.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyParishZone"],
        message: "Indica la parroquia o zona de Ciudad Guayana.",
      });
    }
    if (val.companyAddress.length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyAddress"],
        message: "Indica la dirección física de la empresa.",
      });
    }
    if (val.companyContactName.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyContactName"],
        message: "Indica la persona de contacto en la empresa (RRHH o jefatura).",
      });
    }
  });

export type CompanyProposalInput = z.input<typeof companyProposalSchema>;

export const ACADEMIC_TUTOR_RUBRIC_DIMENSIONS = [
  {
    key: "responsabilidad_puntualidad",
    label: "Responsabilidad y Puntualidad",
    description:
      "Cumplimiento de horario, avance sostenido hacia las 1440 h y entrega puntual de bitácoras.",
  },
  {
    key: "dominio_tecnico",
    label: "Dominio Técnico de la Mención",
    description:
      "Aplicación práctica de conocimientos técnicos de la mención en la empresa receptora.",
  },
  {
    key: "iniciativa_equipo",
    label: "Iniciativa y Trabajo en Equipo",
    description:
      "Ética laboral, comunicación profesional, adaptabilidad y cumplimiento de protocolos.",
  },
  {
    key: "informe_normas",
    label: "Informe Final (14 Normas Oficiales)",
    description:
      "Estructura Capítulos I–III, tercera persona, tiempos en pasado, márgenes y anexos.",
  },
  {
    key: "defensa_exposicion",
    label: "Defensa y Exposición Final",
    description:
      "Claridad expositiva, dominio de respuestas ante el jurado e identidad visual institucional.",
  },
] as const;

export type AcademicTutorRubricKey =
  (typeof ACADEMIC_TUTOR_RUBRIC_DIMENSIONS)[number]["key"];

export const tutorReviewWeeklyLogSchema = z.object({
  logId: z.string().uuid("Identificador de bitácora inválido."),
  approved: z.boolean(),
  tutorComment: z
    .string()
    .trim()
    .max(1000, "La observación no puede exceder los 1000 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const tutorReviewReportSchema = z
  .object({
    reportId: z.string().uuid("Identificador de informe inválido."),
    academicStatus: z.enum(["approved", "changes_requested"]),
    tutorFeedback: z
      .string()
      .trim()
      .max(1500, "Las observaciones no pueden exceder los 1500 caracteres.")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((val, ctx) => {
    if (
      val.academicStatus === "changes_requested" &&
      (!val.tutorFeedback || val.tutorFeedback.length < 10)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tutorFeedback"],
        message:
          "Indica al menos 10 caracteres explicando qué correcciones debe aplicar el pasante.",
      });
    }
  });

const rubricScoreValue = z.coerce
  .number()
  .min(1, "Cada criterio debe estar entre 1 y 20 puntos.")
  .max(20, "Cada criterio debe estar entre 1 y 20 puntos.");

export const tutorEvaluationSchema = z.object({
  placementId: z.string().uuid("Identificador de pasantía inválido."),
  rubricScores: z.object({
    responsabilidad_puntualidad: rubricScoreValue,
    dominio_tecnico: rubricScoreValue,
    iniciativa_equipo: rubricScoreValue,
    informe_normas: rubricScoreValue,
    defensa_exposicion: rubricScoreValue,
  }),
  observations: z
    .string()
    .trim()
    .max(1500, "Las observaciones no pueden exceder los 1500 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export function computeTutorRubricAverage(
  scores: Record<AcademicTutorRubricKey, number>
): number {
  const values = ACADEMIC_TUTOR_RUBRIC_DIMENSIONS.map((d) =>
    Number(scores[d.key] ?? 0)
  );
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 100) / 100;
}

export const INTERNSHIP_FINDING_CATEGORY_LABELS: Record<string, string> = {
  tercera_persona: "Tercera persona",
  tiempos_verbales: "Tiempos verbales (pasado)",
  estructura: "Estructura oficial",
  normas_estilo: "Formato y presentación",
  ortografia: "Ortografía y redacción",
};

export const weeklyLogCreateSchema = z.object({
  placementId: z.string().uuid("Asignación de pasantía inválida."),
  weekNumber: z.coerce
    .number()
    .int("El número de semana debe ser un entero.")
    .min(1, "La semana debe ser al menos 1.")
    .max(45, "La semana no puede exceder 45."),
  hoursLogged: z.coerce
    .number()
    .min(1, "Registra al menos 1 hora semanal.")
    .max(45, "El máximo reglamentario es de 45 horas semanales."),
  activitiesSummary: z
    .string()
    .trim()
    .min(20, "Describe las actividades técnicas realizadas (mínimo 20 caracteres).")
    .max(2000, "El resumen no puede exceder los 2000 caracteres."),
});

export const internshipAiReviewRequestSchema = z.object({
  reportId: z.string().uuid("Identificador de informe inválido."),
  extractedText: z
    .string()
    .trim()
    .min(150, "El documento debe contener texto legible suficiente para analizar.")
    .max(
      MAX_INTERNSHIP_EXTRACTED_CHARS,
      "El extracto excede el límite permitido para el análisis."
    ),
  pageCount: z.number().int().min(1).max(300).default(1),
  mencionName: z.string().trim().max(120).optional().default("Técnica"),
});

export const internshipNormativeFindingSchema = z.object({
  category: z.enum([
    "tercera_persona",
    "tiempos_verbales",
    "estructura",
    "normas_estilo",
    "ortografia",
  ]),
  severity: z.enum(["alta", "media", "sugerencia"]),
  title: z.string().trim().min(1).max(180),
  excerpt: z.string().trim().max(280).nullable().optional().default(null),
  recommendation: z.string().trim().min(1).max(500),
});

export const internshipNormativeReviewSchema = z.object({
  overallScore: z.number().min(0).max(100),
  summary: z.string().trim().min(1).max(1200),
  strengths: z.array(z.string().trim().max(260)).max(8).default([]),
  findings: z.array(internshipNormativeFindingSchema).max(20).default([]),
  chaptersChecklist: z
    .array(
      z.object({
        section: z.string().trim().min(1).max(140),
        detected: z.boolean(),
        note: z.string().trim().max(260).nullable().optional().default(null),
      })
    )
    .max(12)
    .default([]),
  reviewedAt: z.string().optional(),
});

export type InternshipNormativeReview = z.infer<
  typeof internshipNormativeReviewSchema
>;

export type InternshipPdfTemplateKey =
  | "manual_pasante"
  | "caratula_portada"
  | "planilla_postulacion"
  | "control_horas"
  | "carta_postulacion"
  | "rubrica_evaluacion";

export function isValidPdfHeader(bytes: Buffer | Uint8Array): boolean {
  if (bytes.length < 5) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

export function resolveStudentInternshipAccessMode(
  gradeYear: number | null
): "blocked" | "preparacion" | "operativo" {
  if (gradeYear === 6) return "operativo";
  if (gradeYear === 5) return "preparacion";
  return "blocked";
}

export interface InternshipHoursSummary {
  targetHours: number;
  approvedHours: number;
  pendingHours: number;
  totalLoggedHours: number;
  remainingHours: number;
  approvedPercent: number;
  totalLoggedPercent: number;
  estimatedWeeksRemaining: number;
}

export function computeInternshipHoursSummary(
  logs: Array<{ hoursLogged: number; tutorApproved: boolean }>,
  targetHours = INTERNSHIP_TARGET_HOURS
): InternshipHoursSummary {
  let approved = 0;
  let pending = 0;

  for (const log of logs) {
    const h = Number(log.hoursLogged);
    if (!Number.isFinite(h) || h <= 0) continue;
    if (log.tutorApproved) {
      approved += h;
    } else {
      pending += h;
    }
  }

  approved = Math.round(approved * 10) / 10;
  pending = Math.round(pending * 10) / 10;
  const totalLogged = Math.round((approved + pending) * 10) / 10;
  const remaining = Math.max(0, Math.round((targetHours - approved) * 10) / 10);
  const approvedPercent = Math.min(
    100,
    Math.round((approved / targetHours) * 1000) / 10
  );
  const totalLoggedPercent = Math.min(
    100,
    Math.round((totalLogged / targetHours) * 1000) / 10
  );
  const estimatedWeeksRemaining = Math.ceil(remaining / 40);

  return {
    targetHours,
    approvedHours: approved,
    pendingHours: pending,
    totalLoggedHours: totalLogged,
    remainingHours: remaining,
    approvedPercent,
    totalLoggedPercent,
    estimatedWeeksRemaining,
  };
}
