import type {
  StudyFlashcardItem,
  StudySessionItem,
  StudySubjectOption,
  StudyTaskItem,
} from "@/lib/validators/study-zone";
import { isFlashcardDue } from "./sm2";

export interface StudyHeatmapCell {
  dateIso: string;
  minutes: number;
  sessionsCount: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface StudySubjectFocusStat {
  subjectId: string;
  label: string;
  shortLabel: string;
  minutes: number;
  sessionsCount: number;
}

export interface StudyZoneMetrics {
  currentStreakDays: number;
  bestStreakDays: number;
  todayMinutes: number;
  weeklyMinutes: number;
  totalMinutes: number;
  totalSessions: number;
  dueFlashcardsCount: number;
  masteredFlashcardsCount: number;
  pendingTasksCount: number;
  completedTasksThisWeek: number;
  heatmapDays: StudyHeatmapCell[];
  subjectBreakdown: StudySubjectFocusStat[];
}

export function toCaracasDateIso(dateInput: Date | string): string {
  const dt = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(dt.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Caracas",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt);
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const dt = new Date(`${baseIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function resolveHeatLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  if (minutes < 25) return 1;
  if (minutes < 55) return 2;
  if (minutes < 100) return 3;
  return 4;
}

export function computeStudyZoneMetrics(params: {
  sessions: StudySessionItem[];
  tasks: StudyTaskItem[];
  flashcards: StudyFlashcardItem[];
  subjects: StudySubjectOption[];
  todayIso: string;
  now?: Date;
  heatmapDaysCount?: number;
}): StudyZoneMetrics {
  const {
    sessions,
    tasks,
    flashcards,
    subjects,
    todayIso,
    now = new Date(),
    heatmapDaysCount = 126, // 18 semanas completas
  } = params;

  const byDate = new Map<string, { minutes: number; count: number }>();
  let totalMinutes = 0;

  for (const s of sessions) {
    const mins = Math.max(0, Number(s.durationMinutes || 0));
    totalMinutes += mins;
    const dayIso = toCaracasDateIso(s.completedAt);
    const prev = byDate.get(dayIso) ?? { minutes: 0, count: 0 };
    byDate.set(dayIso, { minutes: prev.minutes + mins, count: prev.count + 1 });
  }

  // Hoy y últimos 7 días
  const todayMinutes = byDate.get(todayIso)?.minutes ?? 0;
  let weeklyMinutes = 0;
  for (let offset = 0; offset < 7; offset++) {
    const d = addDaysIso(todayIso, -offset);
    weeklyMinutes += byDate.get(d)?.minutes ?? 0;
  }

  // Racha actual (cuenta hoy si ya estudió; si hoy aún no, permite mantener la racha desde ayer)
  let currentStreakDays = 0;
  let cursor = todayIso;
  if ((byDate.get(cursor)?.minutes ?? 0) === 0) {
    cursor = addDaysIso(todayIso, -1);
  }
  while ((byDate.get(cursor)?.minutes ?? 0) > 0 && currentStreakDays < 365) {
    currentStreakDays += 1;
    cursor = addDaysIso(cursor, -1);
  }

  // Mejor racha histórica dentro de las sesiones cargadas
  const sortedActiveDays = Array.from(byDate.entries())
    .filter(([, v]) => v.minutes > 0)
    .map(([k]) => k)
    .sort();
  let bestStreakDays = currentStreakDays;
  let running = 0;
  let prevDay: string | null = null;
  for (const day of sortedActiveDays) {
    if (prevDay && addDaysIso(prevDay, 1) === day) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestStreakDays) bestStreakDays = running;
    prevDay = day;
  }

  // Matriz de Heatmap (18 semanas terminando hoy)
  const heatmapDays: StudyHeatmapCell[] = [];
  for (let i = heatmapDaysCount - 1; i >= 0; i--) {
    const dateIso = addDaysIso(todayIso, -i);
    const entry = byDate.get(dateIso);
    const minutes = entry?.minutes ?? 0;
    heatmapDays.push({
      dateIso,
      minutes,
      sessionsCount: entry?.count ?? 0,
      level: resolveHeatLevel(minutes),
    });
  }

  // Desglose por asignatura (últimos 30 días o todas las sesiones)
  const subjectMap = new Map(
    subjects.map((s) => [s.curriculumSubjectId, s])
  );
  const bySubject = new Map<string, { minutes: number; count: number }>();
  for (const s of sessions) {
    const key = s.curriculumSubjectId ?? "__general__";
    const prev = bySubject.get(key) ?? { minutes: 0, count: 0 };
    bySubject.set(key, {
      minutes: prev.minutes + Math.max(0, Number(s.durationMinutes || 0)),
      count: prev.count + 1,
    });
  }

  const subjectBreakdown: StudySubjectFocusStat[] = Array.from(bySubject.entries())
    .map(([subjectId, stat]) => {
      const sub = subjectMap.get(subjectId);
      const label = sub ? sub.subjectName : "Estudio general";
      const shortLabel = sub
        ? sub.subjectCode.slice(0, 6)
        : "GEN";
      return {
        subjectId,
        label,
        shortLabel,
        minutes: stat.minutes,
        sessionsCount: stat.count,
      };
    })
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 7);

  const dueFlashcardsCount = flashcards.filter((c) => isFlashcardDue(c, now)).length;
  const masteredFlashcardsCount = flashcards.filter((c) => c.masteryLevel >= 4).length;
  const pendingTasksCount = tasks.filter((t) => t.status !== "done").length;

  const sevenDaysAgoIso = addDaysIso(todayIso, -6);
  const completedTasksThisWeek = tasks.filter(
    (t) =>
      t.status === "done" &&
      t.completedAt !== null &&
      toCaracasDateIso(t.completedAt) >= sevenDaysAgoIso
  ).length;

  return {
    currentStreakDays,
    bestStreakDays,
    todayMinutes,
    weeklyMinutes,
    totalMinutes,
    totalSessions: sessions.length,
    dueFlashcardsCount,
    masteredFlashcardsCount,
    pendingTasksCount,
    completedTasksThisWeek,
    heatmapDays,
    subjectBreakdown,
  };
}
