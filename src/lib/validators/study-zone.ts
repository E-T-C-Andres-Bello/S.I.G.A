import { z } from "zod";

export const STUDY_TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type StudyTaskPriority = (typeof STUDY_TASK_PRIORITIES)[number];

export const STUDY_TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type StudyTaskStatus = (typeof STUDY_TASK_STATUSES)[number];

export const STUDY_AMBIENT_SOUNDS = ["none", "rain", "brown", "library"] as const;
export type StudyAmbientSound = (typeof STUDY_AMBIENT_SOUNDS)[number];

export const STUDY_SESSION_MODES = ["pomodoro", "deep_focus"] as const;
export type StudySessionMode = (typeof STUDY_SESSION_MODES)[number];

export const STUDY_NOTE_SOURCE_KINDS = [
  "cornell_note",
  "pdf_guide",
  "pasted_text",
] as const;
export type StudyNoteSourceKind = (typeof STUDY_NOTE_SOURCE_KINDS)[number];

export const STUDY_ARTIFACT_TYPES = ["mind_map", "study_guide"] as const;
export type StudyArtifactType = (typeof STUDY_ARTIFACT_TYPES)[number];

export const STUDY_NOTEBOOK_ICONS = [
  "notebook",
  "laptop",
  "calculator",
  "chart",
  "flask",
  "briefcase",
  "lightbulb",
  "rocket",
  "globe",
  "award",
  "pen",
  "folder",
] as const;
export type StudyNotebookIcon = (typeof STUDY_NOTEBOOK_ICONS)[number];

export const STUDY_NOTEBOOK_ICON_LABELS: Record<StudyNotebookIcon, string> = {
  notebook: "Cuaderno",
  laptop: "Tecnología",
  calculator: "Cálculo",
  chart: "Análisis",
  flask: "Ciencias",
  briefcase: "Gestión",
  lightbulb: "Ideas",
  rocket: "Proyecto",
  globe: "Idiomas / Mundo",
  award: "Logros",
  pen: "Redacción",
  folder: "Archivo",
};

export const STUDY_AI_MODES = [
  "generate_flashcards",
  "summarize_cornell",
  "notebook_chat",
  "generate_study_plan",
  "generate_mind_map",
] as const;
export type StudyAiMode = (typeof STUDY_AI_MODES)[number];

export const STUDY_TASK_PRIORITY_LABELS: Record<StudyTaskPriority, string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

export const STUDY_TASK_STATUS_LABELS: Record<StudyTaskStatus, string> = {
  todo: "Por hacer",
  in_progress: "En curso",
  done: "Completada",
};

export const STUDY_AMBIENT_SOUND_LABELS: Record<StudyAmbientSound, string> = {
  none: "Silencio",
  rain: "Lluvia suave",
  brown: "Ruido marrón",
  library: "Aula serena",
};

export const STUDY_SOURCE_KIND_LABELS: Record<StudyNoteSourceKind, string> = {
  cornell_note: "Apunte Cornell",
  pdf_guide: "Guía PDF",
  pasted_text: "Texto pegado",
};

export const studySubtaskSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  done: z.boolean(),
});

export type StudySubtaskItem = z.infer<typeof studySubtaskSchema>;

export interface StudySubjectOption {
  curriculumSubjectId: string;
  subjectCode: string;
  subjectName: string;
}

export interface StudyUpcomingEvaluationOption {
  id: string;
  curriculumSubjectId: string | null;
  subjectCode: string;
  subjectName: string;
  title: string;
  typeLabel: string;
  scheduledDate: string;
  weightPercent: number;
}

export interface StudyNotebookItem {
  id: string;
  title: string;
  icon: StudyNotebookIcon;
  curriculumSubjectId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudyTaskItem {
  id: string;
  curriculumSubjectId: string | null;
  notebookId: string | null;
  sourceEvaluationItemId: string | null;
  title: string;
  notes: string;
  dueDate: string | null;
  priority: StudyTaskPriority;
  status: StudyTaskStatus;
  subtasks: StudySubtaskItem[];
  isCompleted: boolean;
  completedAt: string | null;
  updatedAt: string;
}

export interface StudyFlashcardDeckItem {
  id: string;
  curriculumSubjectId: string | null;
  notebookId: string | null;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyFlashcardItem {
  id: string;
  deckId: string;
  frontText: string;
  backText: string;
  hintText: string;
  masteryLevel: number;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  updatedAt: string;
}

export interface StudySessionItem {
  id: string;
  curriculumSubjectId: string | null;
  mode: StudySessionMode;
  durationMinutes: number;
  focusGoal: string;
  ambientSound: StudyAmbientSound;
  startedAt: string;
  completedAt: string;
}

export interface StudyNoteSourceMeta {
  fileName?: string;
  pageCount?: number;
  wordCount?: number;
}

export interface StudyNoteItem {
  id: string;
  curriculumSubjectId: string | null;
  notebookId: string | null;
  title: string;
  cuesText: string;
  notesBody: string;
  summaryText: string;
  isPinned: boolean;
  sourceKind: StudyNoteSourceKind;
  sourceMeta: StudyNoteSourceMeta;
  createdAt: string;
  updatedAt: string;
}

export interface StudyMindMapNode {
  id: string;
  label: string;
  summary?: string;
  children: StudyMindMapNode[];
}

export interface StudyMindMapPayload {
  rootTitle: string;
  generatedBy: "ai" | "offline";
  branches: StudyMindMapNode[];
}

export interface StudyArtifactItem {
  id: string;
  curriculumSubjectId: string | null;
  notebookId: string | null;
  artifactType: StudyArtifactType;
  title: string;
  payload: StudyMindMapPayload | Record<string, unknown>;
  sourceIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StudyNotebookCitation {
  sourceIndex: number;
  sourceId?: string;
  sourceTitle?: string;
  quote: string;
}

export interface StudyNotebookChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: StudyNotebookCitation[];
  followUpQuestions?: string[];
  createdAt: string;
}

export interface StudyZoneWorkspaceData {
  studentName: string;
  mencionName: string | null;
  gradeYear: number | null;
  schoolYearName: string | null;
  todayIso: string;
  aiQuotaRemainingToday: number;
  aiQuotaLimitPerDay: number;
  subjects: StudySubjectOption[];
  upcomingEvaluations: StudyUpcomingEvaluationOption[];
  notebooks: StudyNotebookItem[];
  tasks: StudyTaskItem[];
  decks: StudyFlashcardDeckItem[];
  flashcards: StudyFlashcardItem[];
  sessions: StudySessionItem[];
  notes: StudyNoteItem[];
  artifacts: StudyArtifactItem[];
}

export interface StudyHomePulseData {
  currentStreakDays: number;
  weeklyMinutes: number;
  dueFlashcardsCount: number;
  pendingTasksCount: number;
  totalNotesCount: number;
}

const isoDateOrNull = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.")
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const uuidOrNull = z
  .string()
  .uuid()
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const sourceMetaSchema = z
  .object({
    fileName: z.string().max(180).optional(),
    pageCount: z.number().int().min(1).max(200).optional(),
    wordCount: z.number().int().min(0).max(200000).optional(),
  })
  .optional()
  .default({});

export const studyMutationSchema = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("upsert_notebook"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      title: z
        .string()
        .trim()
        .min(1, "Escribe un nombre para tu cuaderno.")
        .max(120),
      icon: z.enum(STUDY_NOTEBOOK_ICONS).optional().default("notebook"),
      curriculumSubjectId: uuidOrNull,
    }),
  }),
  z.object({
    operation: z.literal("delete_notebook"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    operation: z.literal("upsert_task"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      curriculumSubjectId: uuidOrNull,
      notebookId: uuidOrNull,
      sourceEvaluationItemId: uuidOrNull,
      title: z.string().trim().min(1, "Escribe el título de la tarea.").max(180),
      notes: z.string().max(1200).optional().default(""),
      dueDate: isoDateOrNull,
      priority: z.enum(STUDY_TASK_PRIORITIES).default("medium"),
      status: z.enum(STUDY_TASK_STATUSES).default("todo"),
      subtasks: z.array(studySubtaskSchema).max(20).optional().default([]),
    }),
  }),
  z.object({
    operation: z.literal("batch_create_tasks"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      notebookId: uuidOrNull,
      tasks: z
        .array(
          z.object({
            id: z.string().uuid(),
            curriculumSubjectId: uuidOrNull,
            notebookId: uuidOrNull,
            title: z.string().trim().min(1).max(180),
            notes: z.string().max(1200).optional().default(""),
            dueDate: isoDateOrNull,
            priority: z.enum(STUDY_TASK_PRIORITIES).default("medium"),
            subtasks: z.array(studySubtaskSchema).max(12).optional().default([]),
          })
        )
        .min(1)
        .max(30),
    }),
  }),
  z.object({
    operation: z.literal("delete_task"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    operation: z.literal("upsert_deck"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      curriculumSubjectId: uuidOrNull,
      notebookId: uuidOrNull,
      title: z.string().trim().min(1, "Escribe el nombre del mazo.").max(120),
      description: z.string().max(400).optional().default(""),
    }),
  }),
  z.object({
    operation: z.literal("delete_deck"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    operation: z.literal("upsert_flashcard"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      deckId: z.string().uuid(),
      frontText: z.string().trim().min(1, "Escribe la pregunta o concepto.").max(600),
      backText: z.string().trim().min(1, "Escribe la respuesta.").max(1200),
      hintText: z.string().max(240).optional().default(""),
    }),
  }),
  z.object({
    operation: z.literal("batch_create_flashcards"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      deckId: z.string().uuid(),
      cards: z
        .array(
          z.object({
            id: z.string().uuid(),
            frontText: z.string().trim().min(1).max(600),
            backText: z.string().trim().min(1).max(1200),
            hintText: z.string().max(240).optional().default(""),
          })
        )
        .min(1)
        .max(100),
    }),
  }),
  z.object({
    operation: z.literal("review_flashcard"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      masteryLevel: z.number().int().min(0).max(5),
      easeFactor: z.number().min(1.3).max(3.5),
      intervalDays: z.number().int().min(0).max(3650),
      repetitions: z.number().int().min(0).max(5000),
      nextReviewAt: z.string().datetime(),
    }),
  }),
  z.object({
    operation: z.literal("delete_flashcard"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    operation: z.literal("log_study_session"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      curriculumSubjectId: uuidOrNull,
      mode: z.enum(STUDY_SESSION_MODES).default("pomodoro"),
      durationMinutes: z.number().int().min(1).max(180),
      focusGoal: z.string().max(180).optional().default(""),
      ambientSound: z.enum(STUDY_AMBIENT_SOUNDS).default("none"),
      startedAt: z.string().datetime(),
      completedAt: z.string().datetime(),
    }),
  }),
  z.object({
    operation: z.literal("upsert_note"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      curriculumSubjectId: uuidOrNull,
      notebookId: uuidOrNull,
      title: z.string().trim().min(1, "Escribe un título para tu fuente.").max(140),
      cuesText: z.string().max(3000).optional().default(""),
      notesBody: z.string().max(16000).optional().default(""),
      summaryText: z.string().max(2000).optional().default(""),
      isPinned: z.boolean().optional().default(false),
      sourceKind: z.enum(STUDY_NOTE_SOURCE_KINDS).optional().default("cornell_note"),
      sourceMeta: sourceMetaSchema,
    }),
  }),
  z.object({
    operation: z.literal("delete_note"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    operation: z.literal("upsert_artifact"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
      curriculumSubjectId: uuidOrNull,
      notebookId: uuidOrNull,
      artifactType: z.enum(STUDY_ARTIFACT_TYPES).default("mind_map"),
      title: z.string().trim().min(1).max(140),
      payload: z.record(z.string(), z.unknown()),
      sourceIds: z.array(z.string().max(80)).max(30).optional().default([]),
    }),
  }),
  z.object({
    operation: z.literal("delete_artifact"),
    clientMutationId: z.string().uuid(),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
]);

export type StudyMutationInput = z.infer<typeof studyMutationSchema>;

export const studyDeckExportSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  deckTitle: z.string().trim().min(1).max(120),
  deckDescription: z.string().max(400).optional().default(""),
  cards: z
    .array(
      z.object({
        frontText: z.string().trim().min(1).max(600),
        backText: z.string().trim().min(1).max(1200),
        hintText: z.string().max(240).optional().default(""),
      })
    )
    .min(1, "El archivo no contiene tarjetas válidas.")
    .max(100, "Puedes importar un máximo de 100 tarjetas por archivo."),
});

const notebookSourceContextSchema = z.object({
  index: z.number().int().min(1).max(20),
  title: z.string().trim().min(1).max(140),
  kind: z.string().max(40).optional().default("apunte"),
  excerpt: z.string().trim().min(1).max(3500),
});

export const studyAiRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("generate_flashcards"),
    subjectName: z.string().trim().min(1).max(100).optional().default("Estudio general"),
    topicTitle: z.string().trim().max(140).optional().default(""),
    sourceText: z
      .string()
      .trim()
      .min(30, "Selecciona fuentes o pega al menos 30 caracteres para generar tarjetas.")
      .max(10000, "El texto excede el máximo permitido (10 000 caracteres)."),
    cardCount: z.number().int().min(3).max(12).default(6),
  }),
  z.object({
    mode: z.literal("summarize_cornell"),
    subjectName: z.string().trim().min(1).max(100).optional().default("Estudio general"),
    noteTitle: z.string().trim().min(1).max(140),
    notesBody: z
      .string()
      .trim()
      .min(40, "Escribe al menos 40 caracteres en tus fuentes para sintetizar.")
      .max(12000, "El apunte excede el máximo permitido (12 000 caracteres)."),
  }),
  z.object({
    mode: z.literal("notebook_chat"),
    subjectName: z.string().trim().min(1).max(100).optional().default("Cuaderno general"),
    question: z
      .string()
      .trim()
      .min(3, "Escribe una pregunta más específica sobre tus fuentes.")
      .max(1000),
    sources: z
      .array(notebookSourceContextSchema)
      .min(1, "Marca al menos una fuente en el panel izquierdo para consultar.")
      .max(12),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().max(1000),
        })
      )
      .max(8)
      .optional()
      .default([]),
  }),
  z.object({
    mode: z.literal("generate_study_plan"),
    subjectName: z.string().trim().min(1).max(100).optional().default("Cuaderno general"),
    sources: z
      .array(notebookSourceContextSchema)
      .min(1, "Marca al menos una fuente o evaluación para armar tu plan.")
      .max(12),
    targetDate: isoDateOrNull,
  }),
  z.object({
    mode: z.literal("generate_mind_map"),
    subjectName: z.string().trim().min(1).max(100).optional().default("Cuaderno general"),
    topicTitle: z.string().trim().max(140).optional().default(""),
    sources: z
      .array(notebookSourceContextSchema)
      .min(1, "Marca al menos una fuente para generar el Mapa Mental.")
      .max(10),
  }),
]);

export type StudyAiRequestInput = z.infer<typeof studyAiRequestSchema>;

export const studyAiFlashcardsResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.literal("generate_flashcards"),
  cards: z
    .array(
      z.object({
        frontText: z.string().trim().min(2).max(600),
        backText: z.string().trim().min(2).max(1200),
        hintText: z.string().trim().max(240).optional().default(""),
      })
    )
    .min(1)
    .max(15),
});

export const studyAiCornellResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.literal("summarize_cornell"),
  cuesText: z.string().trim().min(5).max(3000),
  summaryText: z.string().trim().min(10).max(2000),
});

export const studyAiNotebookChatResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.literal("notebook_chat"),
  answer: z.string().trim().min(4).max(4000),
  citations: z
    .array(
      z.object({
        sourceIndex: z.number().int().min(1).max(20),
        quote: z.string().trim().max(240).optional().default(""),
      })
    )
    .max(8)
    .optional()
    .default([]),
  followUpQuestions: z
    .array(z.string().trim().max(200))
    .max(4)
    .optional()
    .default([]),
});

export const studyAiStudyPlanResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.literal("generate_study_plan"),
  planSummary: z.string().trim().max(800).optional().default(""),
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(180),
        priority: z.enum(STUDY_TASK_PRIORITIES).optional().default("medium"),
        dueDate: isoDateOrNull,
        notes: z.string().trim().max(600).optional().default(""),
        subtasks: z.array(z.string().trim().min(1).max(120)).max(6).optional().default([]),
      })
    )
    .min(1)
    .max(10),
});

const mindMapLeafSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(320).optional().default(""),
});

const mindMapBranchSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(320).optional().default(""),
  children: z.array(mindMapLeafSchema).max(8).optional().default([]),
});

export const studyAiMindMapResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.literal("generate_mind_map"),
  rootTitle: z.string().trim().min(2).max(140),
  branches: z.array(mindMapBranchSchema).min(1).max(8),
});

export function scrubStudyTextForLlm(raw: string): string {
  return raw
    .replace(/\b[VvEeJj]-?\d{6,9}\b/g, "[CEDULA_PROTEGIDA]")
    .replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      "[CORREO_PROTEGIDO]"
    )
    .replace(
      /(?:\+?58[\s-]?)?0?(?:412|414|416|424|426|286)[\s-]?\d{3}[\s-]?\d{4}\b/g,
      "[TELEFONO_PROTEGIDO]"
    )
    .replace(/\u0000/g, "")
    .trim();
}
