"use client";

import * as React from "react";
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppChip,
  AppPillBarsChart,
  AppStatCard,
  AppViewMotion,
  type PillBarDatum,
} from "@/components/dashboard/AppPrimitives";
import { Input } from "@/components/ui/input";
import type { StudyZoneMetrics } from "@/features/estudio/metrics";
import {
  STUDY_AMBIENT_SOUNDS,
  STUDY_AMBIENT_SOUND_LABELS,
  type StudyAmbientSound,
  type StudySubjectOption,
  type StudyUpcomingEvaluationOption,
} from "@/lib/validators/study-zone";
import { StudyConsistencySkyline } from "./StudyConsistencySkyline";

export interface PomodoroPreset {
  id: string;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
}

export const POMODORO_PRESETS: readonly PomodoroPreset[] = [
  { id: "classic", label: "25 / 5", focusMinutes: 25, breakMinutes: 5 },
  { id: "deep", label: "50 / 10", focusMinutes: 50, breakMinutes: 10 },
  { id: "sprint", label: "15 / 3", focusMinutes: 15, breakMinutes: 3 },
];

export interface StudyFocusOverviewTabProps {
  metrics: StudyZoneMetrics;
  weeklyGoalMinutes: number;
  onChangeWeeklyGoal: (minutes: number) => void;
  subjects: StudySubjectOption[];
  upcomingEvaluations: StudyUpcomingEvaluationOption[];
  importedEvaluationIds: Set<string>;
  onImportEvaluationToAgenda: (ev: StudyUpcomingEvaluationOption) => void;
  onJumpToTab: (tab: "agenda" | "flashcards" | "apuntes") => void;
  // Estado controlado del Pomodoro
  phase: "focus" | "break";
  focusMinutes: number;
  breakMinutes: number;
  secondsLeft: number;
  totalSeconds: number;
  isRunning: boolean;
  pomodoroSubjectId: string | null;
  focusGoal: string;
  ambientSound: StudyAmbientSound;
  volume: number;
  onSelectPreset: (focusMin: number, breakMin: number) => void;
  onSwitchPhase: (phase: "focus" | "break") => void;
  onToggleRun: () => void;
  onReset: () => void;
  onCompleteNow: () => void;
  onChangePomodoroSubject: (id: string | null) => void;
  onChangeFocusGoal: (goal: string) => void;
  onSelectAmbient: (sound: StudyAmbientSound) => void;
  onChangeVolume: (vol: number) => void;
  onOpenFullscreen: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatShortDate(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

export function StudyFocusOverviewTab({
  metrics,
  weeklyGoalMinutes,
  onChangeWeeklyGoal,
  subjects,
  upcomingEvaluations,
  importedEvaluationIds,
  onImportEvaluationToAgenda,
  onJumpToTab,
  phase,
  focusMinutes,
  secondsLeft,
  totalSeconds,
  isRunning,
  pomodoroSubjectId,
  focusGoal,
  ambientSound,
  volume,
  onSelectPreset,
  onSwitchPhase,
  onToggleRun,
  onReset,
  onCompleteNow,
  onChangePomodoroSubject,
  onChangeFocusGoal,
  onSelectAmbient,
  onChangeVolume,
  onOpenFullscreen,
}: StudyFocusOverviewTabProps) {
  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds))
      : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const weeklyGoalPct = Math.min(
    100,
    Math.round((metrics.weeklyMinutes / Math.max(30, weeklyGoalMinutes)) * 100)
  );

  const subjectBars: PillBarDatum[] = React.useMemo(() => {
    const maxMins = Math.max(
      25,
      ...metrics.subjectBreakdown.map((s) => s.minutes)
    );
    return metrics.subjectBreakdown.map((s, idx) => ({
      key: s.subjectId,
      short: s.shortLabel,
      fullLabel: s.label,
      heightPct: Math.max(18, Math.round((s.minutes / maxMins) * 100)),
      tooltipText: `${s.minutes} min`,
      kind: idx === 0 ? "dark" : idx === 1 ? "mid" : "light",
    }));
  }, [metrics.subjectBreakdown]);

  return (
    <AppViewMotion className="flex flex-col gap-4">
      {/* Fila Bento de 4 KPIs reales */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Racha de constancia"
          value={metrics.currentStreakDays}
          suffix={metrics.currentStreakDays === 1 ? " día" : " días"}
          trendBadge={
            metrics.bestStreakDays > 0
              ? `Récord: ${metrics.bestStreakDays} d`
              : "Inicia hoy"
          }
          trendPositive={metrics.currentStreakDays > 0}
          note={`${metrics.todayMinutes} min registrados hoy`}
        />

        <AppStatCard
          title="Enfoque semanal"
          value={metrics.weeklyMinutes}
          suffix=" min"
          trendBadge={`${weeklyGoalPct}% meta`}
          trendPositive={weeklyGoalPct >= 70}
          note={`Meta: ${weeklyGoalMinutes} min · ${metrics.totalSessions} sesiones`}
        />

        <AppStatCard
          title="Tarjetas por repasar"
          value={metrics.dueFlashcardsCount}
          trendBadge={
            metrics.dueFlashcardsCount === 0 ? "Al día" : "Repaso SM-2"
          }
          trendPositive={metrics.dueFlashcardsCount === 0}
          note={`${metrics.masteredFlashcardsCount} dominadas`}
          onOpen={() => onJumpToTab("flashcards")}
          actionLabel="Ir a repasar tarjetas"
        />

        <AppStatCard
          title="Agenda pendiente"
          value={metrics.pendingTasksCount}
          trendBadge={`${metrics.completedTasksThisWeek} listas (7d)`}
          trendPositive={metrics.completedTasksThisWeek > 0}
          note="Tareas vinculadas a tus áreas"
          onOpen={() => onJumpToTab("agenda")}
          actionLabel="Ir a la agenda"
        />
      </section>

      {/* Grid Principal: Estudio Pomodoro + Heatmap y Evaluaciones */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Estudio Pomodoro Táctil (5 columnas) */}
        <AppCard className="flex flex-col justify-between xl:col-span-5">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <AppCardTitle>Estudio Pomodoro</AppCardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Bloques de enfoque profundo con ambiente sonoro sin conexión
                </p>
              </div>
              <AppChip onClick={onOpenFullscreen}>
                <Maximize2 className="size-3.5" aria-hidden="true" />
                <span>Inmersivo</span>
              </AppChip>
            </div>

            {/* Selector de fase + presets */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-muted p-1">
                {(
                  [
                    { id: "focus", label: "Enfoque" },
                    { id: "break", label: "Descanso" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSwitchPhase(p.id)}
                    className={cn(
                      "siga-focus rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                      phase === p.id
                        ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1">
                {POMODORO_PRESETS.map((preset) => {
                  const active = focusMinutes === preset.focusMinutes;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onSelectPreset(preset.focusMinutes, preset.breakMinutes)
                      }
                      className={cn(
                        "siga-focus rounded-full px-2.5 py-1 text-[11.5px] font-semibold tabular-nums transition-colors",
                        active
                          ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reloj SVG circular táctil */}
            <div className="my-5 flex flex-col items-center">
              <div className="relative grid size-[204px] place-items-center">
                <svg
                  viewBox="0 0 200 200"
                  className="size-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth="11"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke={
                      phase === "focus" ? "var(--fy-700)" : "var(--fy-amber)"
                    }
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    style={{ transition: "stroke-dashoffset 0.5s ease" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-foreground">
                    {formatClock(secondsLeft)}
                  </span>
                  <span className="mt-1.5 text-[11.5px] font-medium text-muted-foreground">
                    {phase === "focus"
                      ? isRunning
                        ? "Enfoque activo"
                        : "Listo para comenzar"
                      : "Recarga energías"}
                  </span>
                </div>
              </div>

              {/* Botonera principal */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onReset}
                  aria-label="Reiniciar temporizador"
                  className="siga-focus grid size-10 place-items-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onToggleRun}
                  className="siga-primary siga-focus inline-flex h-10 min-w-[144px] items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
                >
                  {isRunning ? (
                    <>
                      <Pause className="size-4" aria-hidden="true" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="size-4" aria-hidden="true" />
                      <span>
                        {secondsLeft < totalSeconds ? "Continuar" : "Iniciar"}
                      </span>
                    </>
                  )}
                </button>

                {phase === "focus" && secondsLeft < totalSeconds ? (
                  <button
                    type="button"
                    onClick={onCompleteNow}
                    className="siga-focus inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--fy-soft)] px-3.5 text-xs font-semibold text-[var(--fy-text)] transition-opacity hover:opacity-90"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    <span>Guardar</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* Selector de asignatura + meta de la sesión */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                aria-label="Asignatura de esta sesión"
                value={pomodoroSubjectId ?? ""}
                onChange={(e) =>
                  onChangePomodoroSubject(e.target.value || null)
                }
                className="siga-focus h-9 rounded-xl bg-muted px-3 text-xs font-medium text-foreground outline-none"
              >
                <option value="">Estudio general</option>
                {subjects.map((s) => (
                  <option
                    key={s.curriculumSubjectId}
                    value={s.curriculumSubjectId}
                  >
                    {s.subjectName}
                  </option>
                ))}
              </select>

              <Input
                value={focusGoal}
                onChange={(e) => onChangeFocusGoal(e.target.value)}
                maxLength={140}
                placeholder="Meta: ej. Repasar guía de Redes..."
                className="h-9 rounded-xl border-0 bg-muted text-xs"
              />
            </div>
          </div>

          {/* Mezclador de Paisajes Sonoros 100 % Offline */}
          <div className="mt-4 rounded-[14px] bg-muted p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-foreground">
                {ambientSound === "none" ? (
                  <VolumeX
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                ) : (
                  <Volume2
                    className="size-3.5 text-[var(--fy-mark)]"
                    aria-hidden="true"
                  />
                )}
                Ambiente sonoro sin internet
              </span>
              <input
                type="range"
                aria-label="Volumen del ambiente sonoro"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                className="h-1.5 w-20 cursor-pointer accent-[var(--fy-700)]"
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {STUDY_AMBIENT_SOUNDS.map((sound) => {
                const active = ambientSound === sound;
                return (
                  <button
                    key={sound}
                    type="button"
                    onClick={() => onSelectAmbient(sound)}
                    className={cn(
                      "siga-focus rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors",
                      active
                        ? "bg-card font-semibold text-foreground shadow-[var(--fy-shadow)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {STUDY_AMBIENT_SOUND_LABELS[sound]}
                  </button>
                );
              })}
            </div>
          </div>
        </AppCard>

        {/* Columna derecha (7 columnas): Heatmap + Barras por Materia + Próximas Evaluaciones */}
        <div className="flex flex-col gap-4 xl:col-span-7">
          {/* Mapa de constancia interactivo 2D / 3D */}
          <StudyConsistencySkyline
            heatmapDays={metrics.heatmapDays}
            weeklyGoalMinutes={weeklyGoalMinutes}
            onChangeWeeklyGoal={onChangeWeeklyGoal}
          />

          {/* Fila inferior: Distribución por materia + Próximas evaluaciones del liceo */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {subjectBars.length > 0 ? (
              <AppPillBarsChart
                title="Tiempo por área"
                subtitle="Minutos acumulados en tus sesiones recientes"
                items={subjectBars}
              />
            ) : (
              <AppCard className="flex flex-col justify-between">
                <div>
                  <AppCardTitle>Tiempo por área</AppCardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Tu distribución por asignatura aparecerá al registrar sesiones
                  </p>
                </div>
                <div className="mt-4 rounded-[14px] bg-muted p-5 text-center text-xs text-muted-foreground">
                  Inicia tu primer bloque Pomodoro y elige un área de formación
                  para visualizar dónde inviertes más energía.
                </div>
              </AppCard>
            )}

            {/* Importador en 1 clic de Evaluaciones Reales del Liceo */}
            <AppCard className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <AppCardTitle>Próximas evaluaciones</AppCardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Convierte tus pruebas oficiales en tareas de repaso
                  </p>
                </div>
                <Sparkles
                  className="size-4 shrink-0 text-[var(--fy-mark)]"
                  aria-hidden="true"
                />
              </div>

              {upcomingEvaluations.length === 0 ? (
                <div className="mt-4 flex-1 rounded-[14px] bg-muted p-5 text-center text-xs text-muted-foreground">
                  No tienes evaluaciones programadas próximas en tu plan oficial.
                  Puedes crear tus propios objetivos desde la pestaña Agenda.
                </div>
              ) : (
                <ul className="mt-3.5 space-y-2">
                  {upcomingEvaluations.slice(0, 4).map((ev) => {
                    const imported = importedEvaluationIds.has(ev.id);
                    return (
                      <li
                        key={ev.id}
                        className="flex items-center justify-between gap-2.5 rounded-[14px] bg-muted px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {ev.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
                            {ev.subjectName} · {formatShortDate(ev.scheduledDate)}
                            {ev.weightPercent > 0
                              ? ` · ${ev.weightPercent}%`
                              : ""}
                          </p>
                        </div>

                        {imported ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--fy-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--fy-text)]">
                            <Check className="size-3" aria-hidden="true" />
                            En agenda
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onImportEvaluationToAgenda(ev)}
                            className="siga-focus inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-[var(--fy-shadow)] transition-opacity hover:opacity-85"
                          >
                            <CalendarPlus
                              className="size-3 text-[var(--fy-mark)]"
                              aria-hidden="true"
                            />
                            <span>Añadir</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </AppCard>
          </div>
        </div>
      </div>
    </AppViewMotion>
  );
}
