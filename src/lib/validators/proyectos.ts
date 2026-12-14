import { z } from "zod";

export const PEST_PHASES = [
  "diagnostico",
  "planificacion",
  "ejecucion",
  "evaluacion_feria",
] as const;

export type PestPhase = (typeof PEST_PHASES)[number];

export interface PestPhaseMeta {
  id: PestPhase;
  order: number;
  label: string;
  shortLabel: string;
  description: string;
  deliverableHint: string;
}

export const PEST_PHASE_META: Record<PestPhase, PestPhaseMeta> = {
  diagnostico: {
    id: "diagnostico",
    order: 1,
    label: "Fase I · Diagnóstico Participativo",
    shortLabel: "I · Diagnóstico",
    description:
      "Reconocimiento del entorno institucional o comunitario, detección de necesidades y análisis FODA.",
    deliverableHint: "Contexto, delimitación del problema y Matriz FODA.",
  },
  planificacion: {
    id: "planificacion",
    order: 2,
    label: "Fase II · Planificación Estratégica",
    shortLabel: "II · Planificación",
    description:
      "Definición de objetivos, línea productiva, cronograma y plan de acción con responsables.",
    deliverableHint: "Objetivo general, específicos y matriz de tareas.",
  },
  ejecucion: {
    id: "ejecucion",
    order: 3,
    label: "Fase III · Ejecución y Prototipo",
    shortLabel: "III · Ejecución",
    description:
      "Desarrollo técnico del bien, servicio o prototipo con bitácora semanal, insumos y evidencias.",
    deliverableHint: "Bitácora de avances, lista de insumos y fotografías.",
  },
  evaluacion_feria: {
    id: "evaluacion_feria",
    order: 4,
    label: "Fase IV · Evaluación y Feria",
    shortLabel: "IV · Evaluación y Feria",
    description:
      "Sistematización de aprendizajes, evaluación mediante rúbrica y defensa en la Feria Socioproductiva.",
    deliverableHint: "Sistematización final, rúbrica evaluada y exposición.",
  },
};

export const PEST_APPROVAL_STATUSES = [
  "proposed",
  "active",
  "changes_requested",
  "completed",
  "archived",
] as const;

export type PestApprovalStatus = (typeof PEST_APPROVAL_STATUSES)[number];

export const PEST_APPROVAL_LABELS: Record<PestApprovalStatus, string> = {
  proposed: "Propuesta por revisar",
  active: "En ejecución activa",
  changes_requested: "Ajustes solicitados",
  completed: "Culminado y sistematizado",
  archived: "Archivado",
};

export const PEST_FERIA_STATUSES = [
  "none",
  "nominated",
  "selected",
  "awarded",
] as const;

export type PestFeriaStatus = (typeof PEST_FERIA_STATUSES)[number];

export const PEST_FERIA_LABELS: Record<PestFeriaStatus, string> = {
  none: "Sin postulación",
  nominated: "Postulado por tutoría",
  selected: "Seleccionado para Feria",
  awarded: "Reconocimiento destacado",
};

export const PEST_MEMBER_ROLES = [
  "lider",
  "coordinador_logistica",
  "sistematizador",
  "integrante",
] as const;

export type PestMemberRole = (typeof PEST_MEMBER_ROLES)[number];

export const PEST_MEMBER_ROLE_LABELS: Record<PestMemberRole, string> = {
  lider: "Líder de equipo",
  coordinador_logistica: "Logística e insumos",
  sistematizador: "Sistematización y bitácora",
  integrante: "Integrante técnico",
};

export const PEST_FEEDBACK_VERDICTS = [
  "approved",
  "needs_revision",
  "note",
] as const;

export type PestFeedbackVerdict = (typeof PEST_FEEDBACK_VERDICTS)[number];

export const PEST_FEEDBACK_VERDICT_LABELS: Record<PestFeedbackVerdict, string> = {
  approved: "Aprobado",
  needs_revision: "Requiere ajustes",
  note: "Observación pedagógica",
};

export const PEST_TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type PestTaskPriority = (typeof PEST_TASK_PRIORITIES)[number];

export const PEST_TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type PestTaskStatus = (typeof PEST_TASK_STATUSES)[number];

export const PEST_PRODUCTIVE_LINES_BY_MENCION: Record<string, readonly string[]> = {
  TELEMATICA: [
    "Soporte TI y mantenimiento de redes escolares",
    "Desarrollo de software educativo y web comunitaria",
    "Automatización y electrónica aplicada",
    "Alfabetización digital y seguridad informática",
  ],
  ADUANAS: [
    "Asesoría contable y tributaria a emprendedores locales",
    "Gestión logística, inventario y comercio exterior",
    "Simulación documental aduanera y exportación",
    "Economía comunal y emprendimiento comercial",
  ],
  TURISMO: [
    "Rutas ecoturísticas y patrimonio de Ciudad Guayana",
    "Protocolo, eventos escolares y ferias gastronómicas",
    "Hospitalidad, guiatura bilingüe y cultura regional",
    "Turismo sostenible y emprendimiento artesanal",
  ],
  DEFAULT: [
    "Innovación tecnológica y servicio comunitario",
    "Emprendimiento socioproductivo escolar",
    "Gestión administrativa y organizacional",
  ],
};

export function getSuggestedProductiveLines(mencionCode?: string | null): readonly string[] {
  const norm = (mencionCode ?? "").toUpperCase();
  if (norm.includes("TELEM")) return PEST_PRODUCTIVE_LINES_BY_MENCION.TELEMATICA;
  if (norm.includes("ADU")) return PEST_PRODUCTIVE_LINES_BY_MENCION.ADUANAS;
  if (norm.includes("TUR")) return PEST_PRODUCTIVE_LINES_BY_MENCION.TURISMO;
  return PEST_PRODUCTIVE_LINES_BY_MENCION.DEFAULT;
}

export const PEST_RUBRIC_KEYS = [
  "diagnostico_pertinencia",
  "viabilidad_tecnica",
  "proceso_sistematizacion",
  "socializacion_feria",
] as const;

export type PestRubricKey = (typeof PEST_RUBRIC_KEYS)[number];

export const PEST_RUBRIC_DIMENSIONS: ReadonlyArray<{
  key: PestRubricKey;
  label: string;
  description: string;
  maxScore: number;
}> = [
  {
    key: "diagnostico_pertinencia",
    label: "Diagnóstico y Pertinencia Social",
    description:
      "Claridad del problema detectado, vínculo con la comunidad y justificación socioproductiva.",
    maxScore: 5,
  },
  {
    key: "viabilidad_tecnica",
    label: "Viabilidad y Dominio Técnico",
    description:
      "Aplicación rigurosa de saberes de la mención, funcionalidad del prototipo y gestión de insumos.",
    maxScore: 5,
  },
  {
    key: "proceso_sistematizacion",
    label: "Proceso y Sistematización",
    description:
      "Constancia en la bitácora semanal, cumplimiento de hitos, evidencias y redacción final.",
    maxScore: 5,
  },
  {
    key: "socializacion_feria",
    label: "Socialización y Defensa en Feria",
    description:
      "Dominio expositivo, argumentación técnica ante el jurado y presentación del stand.",
    maxScore: 5,
  },
];

export const PEST_EVIDENCE_KEY_REGEX =
  /^pest-evidence\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

export const MAX_PEST_EVIDENCE_BYTES = 512 * 1024;

const fodaBucketSchema = z
  .array(z.string().trim().min(2).max(160))
  .max(10)
  .default([]);

export const pestFodaSchema = z.object({
  fortalezas: fodaBucketSchema,
  oportunidades: fodaBucketSchema,
  debilidades: fodaBucketSchema,
  amenazas: fodaBucketSchema,
});

export type PestFodaMatrix = z.infer<typeof pestFodaSchema>;

export const pestMaterialItemSchema = z.object({
  item: z.string().trim().min(2, "Indica el insumo o material.").max(100),
  quantity: z.string().trim().max(40).default("1"),
  source: z
    .enum(["equipo", "institucion", "comunidad", "reutilizado"])
    .default("equipo"),
});

export type PestMaterialItem = z.infer<typeof pestMaterialItemSchema>;

export const pestRubricScoresSchema = z.object({
  diagnostico_pertinencia: z.number().min(0).max(5),
  viabilidad_tecnica: z.number().min(0).max(5),
  proceso_sistematizacion: z.number().min(0).max(5),
  socializacion_feria: z.number().min(0).max(5),
});

export type PestRubricScores = z.infer<typeof pestRubricScoresSchema>;

export const pestCreateProjectSchema = z.object({
  sectionId: z.string().uuid("Sección inválida."),
  title: z
    .string()
    .trim()
    .min(4, "El título del proyecto debe tener al menos 4 caracteres.")
    .max(180, "El título no puede superar los 180 caracteres."),
  productiveLine: z
    .string()
    .trim()
    .min(3, "Selecciona o escribe una línea productiva.")
    .max(120, "La línea productiva no puede superar los 120 caracteres."),
  communityBeneficiary: z
    .string()
    .trim()
    .max(240, "Máximo 240 caracteres.")
    .default(""),
  problemStatement: z
    .string()
    .trim()
    .max(1500, "Máximo 1500 caracteres.")
    .default(""),
  generalObjective: z
    .string()
    .trim()
    .max(600, "Máximo 600 caracteres.")
    .default(""),
  memberUserIds: z
    .array(z.string().uuid("Identificador de integrante inválido."))
    .min(1, "Debes incluir al menos 1 integrante.")
    .max(6, "Un equipo PEST puede tener máximo 6 integrantes."),
  leaderUserId: z.string().uuid("Líder de equipo inválido.").nullable().default(null),
});

export type PestCreateProjectInput = z.infer<typeof pestCreateProjectSchema>;

export const pestUpdateProjectSheetSchema = z.object({
  projectId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(4, "El título debe tener al menos 4 caracteres.")
    .max(180),
  productiveLine: z
    .string()
    .trim()
    .min(3, "Indica la línea productiva.")
    .max(120),
  communityBeneficiary: z.string().trim().max(240).default(""),
  problemStatement: z.string().trim().max(1500).default(""),
  generalObjective: z.string().trim().max(600).default(""),
  specificObjectives: z
    .array(z.string().trim().min(3).max(240))
    .max(6)
    .default([]),
  fodaMatrix: pestFodaSchema,
  systematizationSummary: z.string().trim().max(2000).default(""),
  memberRoles: z
    .array(
      z.object({
        userId: z.string().uuid(),
        memberRole: z.enum(PEST_MEMBER_ROLES),
      })
    )
    .max(6)
    .optional(),
});

export type PestUpdateProjectSheetInput = z.infer<
  typeof pestUpdateProjectSheetSchema
>;

export const pestManageMembersSchema = z.object({
  projectId: z.string().uuid(),
  memberUserIds: z
    .array(z.string().uuid())
    .min(1, "El equipo debe conservar al menos 1 integrante.")
    .max(6, "Máximo 6 integrantes por equipo."),
  leaderUserId: z.string().uuid().nullable().default(null),
});

export type PestManageMembersInput = z.infer<typeof pestManageMembersSchema>;

export const pestSaveTaskSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid().nullable().default(null),
  phase: z.enum(PEST_PHASES),
  title: z
    .string()
    .trim()
    .min(2, "Escribe un título corto para la actividad.")
    .max(160),
  description: z.string().trim().max(600).default(""),
  assigneeUserId: z.string().uuid().nullable().default(null),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.")
    .nullable()
    .default(null),
  priority: z.enum(PEST_TASK_PRIORITIES).default("medium"),
  status: z.enum(PEST_TASK_STATUSES).default("todo"),
  verificationSource: z.string().trim().max(200).default(""),
});

export type PestSaveTaskInput = z.infer<typeof pestSaveTaskSchema>;

export const pestDeleteTaskSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid(),
});

export const pestCreateLogSchema = z.object({
  projectId: z.string().uuid(),
  phase: z.enum(PEST_PHASES),
  weekNumber: z.number().int().min(1).max(40).nullable().default(null),
  activityDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de actividad inválida."),
  title: z
    .string()
    .trim()
    .min(3, "El título de la bitácora debe tener al menos 3 caracteres.")
    .max(160),
  summary: z
    .string()
    .trim()
    .min(5, "Describe las actividades realizadas (mínimo 5 caracteres).")
    .max(2000),
  materials: z.array(pestMaterialItemSchema).max(16).default([]),
  evidenceStorageKey: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || PEST_EVIDENCE_KEY_REGEX.test(val),
      "Referencia de evidencia fotográfica inválida."
    )
    .nullable()
    .default(null),
  clientMutationId: z.string().uuid(),
});

export type PestCreateLogInput = z.infer<typeof pestCreateLogSchema>;

export const pestFeedbackSchema = z.object({
  projectId: z.string().uuid(),
  phase: z.enum(PEST_PHASES),
  title: z
    .string()
    .trim()
    .min(3, "Indica el asunto de la observación.")
    .max(160),
  summary: z
    .string()
    .trim()
    .min(5, "Escribe la retroalimentación para el equipo.")
    .max(2000),
  verdict: z.enum(PEST_FEEDBACK_VERDICTS),
  nextPhase: z.enum(PEST_PHASES).nullable().default(null),
  nextApprovalStatus: z.enum(PEST_APPROVAL_STATUSES).nullable().default(null),
});

export type PestFeedbackInput = z.infer<typeof pestFeedbackSchema>;

export const pestRubricEvaluationSchema = z.object({
  projectId: z.string().uuid(),
  rubricScores: pestRubricScoresSchema,
  nominateFeria: z.boolean().default(false),
  observations: z.string().trim().max(1200).default(""),
});

export type PestRubricEvaluationInput = z.infer<
  typeof pestRubricEvaluationSchema
>;

export const pestCoordinationManageSchema = z.object({
  projectId: z.string().uuid(),
  feriaStatus: z.enum(PEST_FERIA_STATUSES),
  feriaStandLabel: z.string().trim().max(80).default(""),
  feriaNotes: z.string().trim().max(600).default(""),
  newTutorUserId: z.string().uuid().nullable().default(null),
  archive: z.boolean().default(false),
});

export type PestCoordinationManageInput = z.infer<
  typeof pestCoordinationManageSchema
>;

// ---------------------------------------------------------------------------
// Informes PDF (Anteproyecto / Informe Final), Presupuesto y Planillas MPPE
// ---------------------------------------------------------------------------

export const PEST_REPORT_KINDS = ["anteproyecto", "informe_final"] as const;
export type PestReportKind = (typeof PEST_REPORT_KINDS)[number];

export const PEST_REPORT_KIND_LABELS: Record<PestReportKind, string> = {
  anteproyecto: "Anteproyecto",
  informe_final: "Informe Final",
};

export const PEST_REPORT_STATUSES = [
  "draft",
  "submitted",
  "changes_requested",
  "approved",
] as const;
export type PestReportStatus = (typeof PEST_REPORT_STATUSES)[number];

export const PEST_REPORT_STATUS_LABELS: Record<PestReportStatus, string> = {
  draft: "Borrador guardado",
  submitted: "Enviado a revisión",
  changes_requested: "Ajustes solicitados",
  approved: "Aprobado por tutoría",
};

export const PEST_REPORT_KEY_REGEX =
  /^pest-reports\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/v\d+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i;

export const MAX_PEST_REPORT_BYTES = 20 * 1024 * 1024;

export const PEST_BUDGET_CATEGORIES = [
  "materiales",
  "herramientas",
  "servicios",
  "logistica",
  "difusion",
] as const;
export type PestBudgetCategory = (typeof PEST_BUDGET_CATEGORIES)[number];

export const PEST_BUDGET_CATEGORY_LABELS: Record<PestBudgetCategory, string> = {
  materiales: "Materiales e insumos",
  herramientas: "Herramientas y equipos",
  servicios: "Servicios y licencias",
  logistica: "Logística y traslados",
  difusion: "Material de Feria",
};

export const PEST_BUDGET_FUNDING_SOURCES = [
  "autogestion",
  "institucion",
  "comunidad",
  "reutilizado",
] as const;
export type PestBudgetFundingSource =
  (typeof PEST_BUDGET_FUNDING_SOURCES)[number];

export const PEST_BUDGET_FUNDING_LABELS: Record<
  PestBudgetFundingSource,
  string
> = {
  autogestion: "Autogestión del equipo",
  institucion: "Aporte institucional",
  comunidad: "Aliado o comunidad",
  reutilizado: "Material reutilizado",
};

export const pestBudgetItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  concept: z
    .string()
    .trim()
    .min(2, "Indica la descripción del rubro o insumo.")
    .max(120, "Máximo 120 caracteres por concepto."),
  category: z.enum(PEST_BUDGET_CATEGORIES).default("materiales"),
  unit: z.string().trim().min(1).max(24).default("Und."),
  quantity: z.number().min(0.01, "Cantidad mínima 0.01.").max(99999),
  unitCost: z.number().min(0, "El costo no puede ser negativo.").max(999999),
  fundingSource: z.enum(PEST_BUDGET_FUNDING_SOURCES).default("autogestion"),
});

export type PestBudgetItem = z.infer<typeof pestBudgetItemSchema>;

export const pestBudgetSchema = z.object({
  currency: z.enum(["USD", "VES"]).default("USD"),
  fundingStrategy: z.string().trim().max(800).default(""),
  sustainabilityPlan: z.string().trim().max(800).default(""),
  items: z.array(pestBudgetItemSchema).max(40).default([]),
});

export type PestBudgetData = z.infer<typeof pestBudgetSchema>;

export const DEFAULT_PEST_BUDGET: PestBudgetData = {
  currency: "USD",
  fundingStrategy: "",
  sustainabilityPlan: "",
  items: [],
};

export function parsePestBudget(raw: unknown): PestBudgetData {
  const parsed = pestBudgetSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return {
    ...DEFAULT_PEST_BUDGET,
    items: [],
  };
}

export const pestSaveBudgetSchema = z.object({
  projectId: z.string().uuid(),
  budget: pestBudgetSchema,
});

export type PestSaveBudgetInput = z.infer<typeof pestSaveBudgetSchema>;

export const pestReviewReportSchema = z.object({
  reportId: z.string().uuid("Entrega de informe inválida."),
  reviewStatus: z.enum(["approved", "changes_requested"]),
  tutorFeedback: z.string().trim().max(1500).default(""),
});

export type PestReviewReportInput = z.infer<typeof pestReviewReportSchema>;

export const PEST_PDF_TEMPLATE_KEYS = [
  "portada_oficial",
  "planilla_registro",
  "planilla_presupuesto",
  "planilla_asesorias",
  "acta_culminacion",
  "ficha_completa",
] as const;

export type PestPdfTemplateKey = (typeof PEST_PDF_TEMPLATE_KEYS)[number];

export const PEST_PDF_TEMPLATES_CATALOG: ReadonlyArray<{
  key: PestPdfTemplateKey;
  title: string;
  subtitle: string;
  description: string;
}> = [
  {
    key: "portada_oficial",
    title: "Portada Oficial MPPE",
    subtitle: "Normas de presentación",
    description:
      "Portada institucional con Escudo E.T.C. \"Andrés Bello\", emblema MPPE, membrete oficial, título del proyecto, equipo y tutoría.",
  },
  {
    key: "planilla_registro",
    title: "Planilla de Registro y Título",
    subtitle: "Inscripción de equipo",
    description:
      "Formato oficial de inscripción de integrantes, roles, línea productiva, comunidad beneficiaria y firma de aval del docente tutor.",
  },
  {
    key: "planilla_presupuesto",
    title: "Planilla de Presupuesto y Costos",
    subtitle: "Factibilidad económica",
    description:
      "Cuadro de cómputo de insumos, costos unitarios, fuentes de financiamiento y plan de sostenibilidad listo para consignar.",
  },
  {
    key: "planilla_asesorias",
    title: "Control de Asesorías",
    subtitle: "Seguimiento presencial y digital",
    description:
      "Registro cronológico de revisiones emitidas con filas adicionales para sellos y firmas de tutoría en aula.",
  },
  {
    key: "acta_culminacion",
    title: "Acta de Culminación y Feria",
    subtitle: "Cierre y rúbrica MPPE (20 pts)",
    description:
      "Acta con desglose de evaluación sobre 20 puntos, estado de entregas PDF aprobadas y firmas de Tutoría, Coordinación y Dirección.",
  },
  {
    key: "ficha_completa",
    title: "Dossier Integral del Proyecto",
    subtitle: "Expediente completo",
    description:
      "Compendio completo con Ficha Metodológica, Matriz FODA, Plan de Acción, Presupuesto, Bitácora y Sistematización.",
  },
];
