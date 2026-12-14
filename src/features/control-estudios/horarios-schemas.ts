import { z } from "zod";
import type {
  SchoolYearItem,
  SectionItem,
  TeacherOption,
} from "./core-schemas";

export interface ScheduleTimePreset {
  id: string;
  label: string;
  blockLabel: string;
  startTime: string;
  endTime: string;
  kind: "double" | "single";
}

export const ETC_TIME_BLOCK_PRESETS: readonly ScheduleTimePreset[] = [
  // Bloques dobles (2 horas académicas) — Turno integral 07:00 – 15:30
  {
    id: "b1-2",
    label: "Bloque 1-2 · 7:00 – 8:30",
    blockLabel: "Bloque 1-2",
    startTime: "07:00",
    endTime: "08:30",
    kind: "double",
  },
  {
    id: "b3-4",
    label: "Bloque 3-4 · 9:00 – 10:30",
    blockLabel: "Bloque 3-4",
    startTime: "09:00",
    endTime: "10:30",
    kind: "double",
  },
  {
    id: "b5-6",
    label: "Bloque 5-6 · 10:30 – 12:00",
    blockLabel: "Bloque 5-6",
    startTime: "10:30",
    endTime: "12:00",
    kind: "double",
  },
  {
    id: "b7-8",
    label: "Bloque 7-8 · 12:45 – 2:15",
    blockLabel: "Bloque 7-8",
    startTime: "12:45",
    endTime: "14:15",
    kind: "double",
  },
  {
    id: "b9-10",
    label: "Bloque 9-10 · 2:15 – 3:30",
    blockLabel: "Bloque 9-10",
    startTime: "14:15",
    endTime: "15:30",
    kind: "double",
  },
  // Bloques sencillos (1 hora académica = 45 min)
  {
    id: "b1",
    label: "Bloque 1 · 7:00 – 7:45",
    blockLabel: "Bloque 1",
    startTime: "07:00",
    endTime: "07:45",
    kind: "single",
  },
  {
    id: "b2",
    label: "Bloque 2 · 7:45 – 8:30",
    blockLabel: "Bloque 2",
    startTime: "07:45",
    endTime: "08:30",
    kind: "single",
  },
  {
    id: "b3",
    label: "Bloque 3 · 9:00 – 9:45",
    blockLabel: "Bloque 3",
    startTime: "09:00",
    endTime: "09:45",
    kind: "single",
  },
  {
    id: "b4",
    label: "Bloque 4 · 9:45 – 10:30",
    blockLabel: "Bloque 4",
    startTime: "09:45",
    endTime: "10:30",
    kind: "single",
  },
  {
    id: "b5",
    label: "Bloque 5 · 10:30 – 11:15",
    blockLabel: "Bloque 5",
    startTime: "10:30",
    endTime: "11:15",
    kind: "single",
  },
  {
    id: "b6",
    label: "Bloque 6 · 11:15 – 12:00",
    blockLabel: "Bloque 6",
    startTime: "11:15",
    endTime: "12:00",
    kind: "single",
  },
  {
    id: "b7",
    label: "Bloque 7 · 12:45 – 1:30",
    blockLabel: "Bloque 7",
    startTime: "12:45",
    endTime: "13:30",
    kind: "single",
  },
  {
    id: "b8",
    label: "Bloque 8 · 1:30 – 2:15",
    blockLabel: "Bloque 8",
    startTime: "13:30",
    endTime: "14:15",
    kind: "single",
  },
  {
    id: "b9",
    label: "Bloque 9 · 2:15 – 3:00",
    blockLabel: "Bloque 9",
    startTime: "14:15",
    endTime: "15:00",
    kind: "single",
  },
] as const;

export const ETC_ROOM_PRESETS = [
  "Lab. Informática",
  "Lab. Biología",
  "Bloque Comercial",
  "Salón Protocolo y Turismo",
  "Biblioteca Escolar",
  "Patio Central",
] as const;

/**
 * Normaliza valores `TIME` de PostgreSQL (`"07:00:00"` o `"07:00"`) a `"HH:MM"`.
 */
export function normalizeTimeHHMM(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "07:00";
  const h = String(Number(match[1])).padStart(2, "0");
  const m = match[2] ?? "00";
  return `${h}:${m}`;
}

export function timeHHMMToMinutes(raw: string): number {
  const normalized = normalizeTimeHHMM(raw);
  const [hStr, mStr] = normalized.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * Calcula horas académicas equivalentes (1 hora académica = 45 min, redondeada a 0.5).
 */
export function calculateAcademicHours(
  startTime: string,
  endTime: string
): number {
  const start = timeHHMMToMinutes(startTime);
  const end = timeHHMMToMinutes(endTime);
  if (end <= start) return 0;
  return Math.round(((end - start) / 45) * 2) / 2;
}

export function suggestRoomForSubject(params: {
  isTechnicalCore: boolean;
  mencionName: string;
  gradeYear: number;
  sectionLetter: string;
}): string {
  const m = params.mencionName.toLowerCase();
  if (params.isTechnicalCore) {
    if (m.includes("telem")) return "Lab. Informática";
    if (m.includes("aduan")) return "Bloque Comercial";
    if (m.includes("turis")) return "Salón Protocolo y Turismo";
  }
  return `Aula ${params.gradeYear}-${params.sectionLetter}`;
}

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const upsertScheduleBlockSchema = z
  .object({
    id: z.string().uuid().optional(),
    schoolYearId: z.string().uuid(),
    sectionId: z.string().uuid(),
    teacherAssignmentId: z.string().uuid(),
    dayOfWeek: z.number().int().min(1).max(5),
    blockLabel: z
      .string()
      .trim()
      .min(1, "Ingresa la etiqueta del bloque (ej. Bloque 1-2).")
      .max(40, "La etiqueta del bloque no debe superar 40 caracteres."),
    startTime: z
      .string()
      .trim()
      .regex(HHMM_REGEX, "Hora de inicio inválida (formato HH:MM)."),
    endTime: z
      .string()
      .trim()
      .regex(HHMM_REGEX, "Hora de finalización inválida (formato HH:MM)."),
    roomLabel: z
      .string()
      .trim()
      .min(1, "Indica el aula o espacio asignado.")
      .max(80, "El nombre del aula no debe superar 80 caracteres."),
  })
  .superRefine((val, ctx) => {
    const startMin = timeHHMMToMinutes(val.startTime);
    const endMin = timeHHMMToMinutes(val.endTime);

    if (startMin < 6 * 60 + 30) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startTime"],
        message: "La hora de inicio debe ser desde las 06:30 a. m. en adelante.",
      });
    }
    if (endMin > 18 * 60) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "La hora de cierre no puede superar las 06:00 p. m.",
      });
    }
    if (endMin <= startMin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "La hora de finalización debe ser posterior a la de inicio.",
      });
    }
  });

export const deleteScheduleBlockSchema = z.object({
  id: z.string().uuid(),
});

export const clearSectionScheduleSchema = z.object({
  schoolYearId: z.string().uuid(),
  sectionId: z.string().uuid(),
});

export const copySectionScheduleSchema = z
  .object({
    schoolYearId: z.string().uuid(),
    sourceSectionId: z.string().uuid(),
    targetSectionId: z.string().uuid(),
    replaceExisting: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.sourceSectionId === val.targetSectionId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetSectionId"],
        message: "Selecciona una sección origen diferente a la sección destino.",
      });
    }
  });

export interface ScheduleBlockAdminItem {
  id: string;
  schoolYearId: string;
  sectionId: string;
  sectionLabel: string;
  gradeYear: number;
  sectionLetter: string;
  mencionId: string;
  mencionName: string;
  teacherAssignmentId: string;
  curriculumSubjectId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  isTechnicalCore: boolean;
  weeklyHoursTarget: number;
  teacherUserId: string;
  teacherName: string;
  dayOfWeek: number;
  blockLabel: string;
  startTime: string;
  endTime: string;
  roomLabel: string;
}

export interface ScheduleAssignmentOption {
  id: string;
  sectionId: string;
  curriculumSubjectId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  weeklyHours: number;
  isTechnicalCore: boolean;
  curriculumComponent: string | null;
  teacherUserId: string;
  teacherName: string;
}

export interface ControlEstudiosHorariosData {
  activeSchoolYear: SchoolYearItem | null;
  sections: SectionItem[];
  assignments: ScheduleAssignmentOption[];
  schedules: ScheduleBlockAdminItem[];
  teachers: TeacherOption[];
}
