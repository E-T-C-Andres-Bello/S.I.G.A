"use client";

import * as React from "react";
import {
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Columns3,
  ListTodo,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
} from "@/components/dashboard/AppPrimitives";
import { Input } from "@/components/ui/input";
import {
  STUDY_TASK_PRIORITIES,
  STUDY_TASK_PRIORITY_LABELS,
  STUDY_TASK_STATUSES,
  STUDY_TASK_STATUS_LABELS,
  type StudySubjectOption,
  type StudyTaskItem,
  type StudyTaskPriority,
  type StudyTaskStatus,
  type StudyUpcomingEvaluationOption,
} from "@/lib/validators/study-zone";

export interface StudyAgendaTabProps {
  tasks: StudyTaskItem[];
  subjects: StudySubjectOption[];
  selectedSubjectId: string | null;
  upcomingEvaluations: StudyUpcomingEvaluationOption[];
  importedEvaluationIds: Set<string>;
  onCreateTask: (input: {
    title: string;
    curriculumSubjectId: string | null;
    dueDate: string | null;
    priority: StudyTaskPriority;
    notes: string;
  }) => void;
  onUpdateTask: (task: StudyTaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onImportEvaluationToAgenda: (ev: StudyUpcomingEvaluationOption) => void;
}

const PRIORITY_BADGE_STYLES: Record<StudyTaskPriority, string> = {
  high: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  medium: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  low: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
};

function formatDueDate(iso: string | null): string {
  if (!iso) return "Sin fecha";
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

export function StudyAgendaTab({
  tasks,
  subjects,
  selectedSubjectId,
  upcomingEvaluations,
  importedEvaluationIds,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onImportEvaluationToAgenda,
}: StudyAgendaTabProps) {
  const [viewMode, setViewMode] = React.useState<"kanban" | "list">("kanban");
  const [search, setSearch] = React.useState("");
  const [priorityFilter, setPriorityFilter] = React.useState<
    "all" | StudyTaskPriority
  >("all");

  // Formulario rápido de alta
  const [title, setTitle] = React.useState("");
  const [customSubjectId, setCustomSubjectId] = React.useState<string | null>(
    null
  );
  const subjectId = customSubjectId ?? selectedSubjectId ?? "";
  const [dueDate, setDueDate] = React.useState("");
  const [priority, setPriority] = React.useState<StudyTaskPriority>("medium");
  const [notes, setNotes] = React.useState("");

  // Subtarea en edición por tarjeta
  const [subtaskDrafts, setSubtaskDrafts] = React.useState<
    Record<string, string>
  >({});

  const subjectMap = React.useMemo(
    () => new Map(subjects.map((s) => [s.curriculumSubjectId, s])),
    [subjects]
  );

  const q = search.trim().toLowerCase();
  const filteredTasks = React.useMemo(() => {
    return tasks.filter((t) => {
      if (selectedSubjectId && t.curriculumSubjectId !== selectedSubjectId) {
        return false;
      }
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const subName = t.curriculumSubjectId
          ? subjectMap.get(t.curriculumSubjectId)?.subjectName ?? ""
          : "";
        const hay = `${t.title} ${t.notes} ${subName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, selectedSubjectId, priorityFilter, q, subjectMap]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onCreateTask({
      title: clean,
      curriculumSubjectId: subjectId || null,
      dueDate: dueDate || null,
      priority,
      notes: notes.trim(),
    });
    setTitle("");
    setDueDate("");
    setNotes("");
    setPriority("medium");
  };

  const handleCycleStatus = (task: StudyTaskItem, nextStatus: StudyTaskStatus) => {
    const isCompleted = nextStatus === "done";
    onUpdateTask({
      ...task,
      status: nextStatus,
      isCompleted,
      completedAt: isCompleted ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddSubtask = (task: StudyTaskItem) => {
    const draft = (subtaskDrafts[task.id] ?? "").trim();
    if (!draft) return;
    const nextSubtasks = [
      ...task.subtasks,
      { id: crypto.randomUUID(), title: draft.slice(0, 120), done: false },
    ];
    onUpdateTask({
      ...task,
      subtasks: nextSubtasks,
      updatedAt: new Date().toISOString(),
    });
    setSubtaskDrafts((prev) => ({ ...prev, [task.id]: "" }));
  };

  const handleToggleSubtask = (task: StudyTaskItem, subId: string) => {
    const nextSubtasks = task.subtasks.map((st) =>
      st.id === subId ? { ...st, done: !st.done } : st
    );
    onUpdateTask({
      ...task,
      subtasks: nextSubtasks,
      updatedAt: new Date().toISOString(),
    });
  };

  const pendingEvalsToImport = React.useMemo(
    () =>
      upcomingEvaluations.filter(
        (ev) =>
          !importedEvaluationIds.has(ev.id) &&
          (!selectedSubjectId || ev.curriculumSubjectId === selectedSubjectId)
      ),
    [upcomingEvaluations, importedEvaluationIds, selectedSubjectId]
  );

  const renderTaskCard = (task: StudyTaskItem) => {
    const subject = task.curriculumSubjectId
      ? subjectMap.get(task.curriculumSubjectId)
      : null;
    const doneSubs = task.subtasks.filter((s) => s.done).length;

    return (
      <div
        key={task.id}
        className={cn(
          "rounded-[16px] bg-muted p-3.5 transition-opacity",
          task.status === "done" && "opacity-75"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() =>
                handleCycleStatus(
                  task,
                  task.status === "done" ? "todo" : "done"
                )
              }
              aria-label={
                task.status === "done"
                  ? "Marcar como pendiente"
                  : "Marcar como completada"
              }
              className="siga-focus mt-0.5 shrink-0 text-[var(--fy-mark)]"
            >
              {task.status === "done" ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                <Circle
                  className="size-4 text-muted-foreground hover:text-foreground"
                  aria-hidden="true"
                />
              )}
            </button>
            <div className="min-w-0">
              <p
                className={cn(
                  "text-sm font-semibold text-foreground leading-snug",
                  task.status === "done" && "line-through text-muted-foreground"
                )}
              >
                {task.title}
              </p>
              {task.notes ? (
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                  {task.notes}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDeleteTask(task.id)}
            aria-label="Eliminar tarea"
            className="siga-focus rounded-lg p-1 text-muted-foreground hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Etiquetas: asignatura, prioridad, fecha */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          {subject ? (
            <span className="rounded-full bg-card px-2.5 py-0.5 font-medium text-foreground">
              {subject.subjectName}
            </span>
          ) : null}
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 font-semibold",
              PRIORITY_BADGE_STYLES[task.priority]
            )}
          >
            {STUDY_TASK_PRIORITY_LABELS[task.priority]}
          </span>
          {task.dueDate ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 font-medium text-muted-foreground tabular-nums">
              <Calendar className="size-3" aria-hidden="true" />
              {formatDueDate(task.dueDate)}
            </span>
          ) : null}
        </div>

        {/* Subtareas */}
        {task.subtasks.length > 0 ? (
          <div className="mt-3 space-y-1.5 rounded-xl bg-card p-2.5">
            <div className="flex items-center justify-between text-[10.5px] font-medium text-muted-foreground">
              <span>Pasos</span>
              <span className="tabular-nums">
                {doneSubs}/{task.subtasks.length}
              </span>
            </div>
            {task.subtasks.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleToggleSubtask(task, st.id)}
                className="flex w-full items-center gap-2 text-left text-xs text-foreground"
              >
                <span
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded border transition-colors",
                    st.done
                      ? "border-[var(--fy-700)] bg-[var(--fy-700)] text-white"
                      : "border-border bg-background"
                  )}
                >
                  {st.done ? <Check className="size-2.5" /> : null}
                </span>
                <span
                  className={cn(
                    "truncate",
                    st.done && "line-through text-muted-foreground"
                  )}
                >
                  {st.title}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {/* Agregar paso rápido + mover de columna */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2.5">
          <div className="flex flex-1 items-center gap-1.5 min-w-[140px]">
            <input
              type="text"
              value={subtaskDrafts[task.id] ?? ""}
              onChange={(e) =>
                setSubtaskDrafts((prev) => ({
                  ...prev,
                  [task.id]: e.target.value,
                }))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSubtask(task);
                }
              }}
              placeholder="Añadir paso..."
              className="h-7 w-full rounded-lg bg-card px-2.5 text-[11.5px] text-foreground placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-[var(--fy-700)]"
            />
            {(subtaskDrafts[task.id] ?? "").trim().length > 0 ? (
              <button
                type="button"
                onClick={() => handleAddSubtask(task)}
                className="rounded-lg bg-[var(--fy-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--fy-text)]"
              >
                +
              </button>
            ) : null}
          </div>

          <select
            aria-label="Estado de la tarea"
            value={task.status}
            onChange={(e) =>
              handleCycleStatus(task, e.target.value as StudyTaskStatus)
            }
            className="h-7 rounded-lg bg-card px-2 text-[11px] font-semibold text-foreground outline-none"
          >
            {STUDY_TASK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {STUDY_TASK_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Barra de creación rápida */}
      <AppCard>
        <div>
          <AppCardTitle>Nueva tarea de estudio</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Organiza pendientes personales por área; se guardan incluso sin conexión
          </p>
        </div>
        <form
          onSubmit={handleCreate}
          className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-12"
        >
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={180}
            placeholder="Ej. Resolver ejercicios del tema 3 de Contabilidad..."
            className="h-10 rounded-xl border-0 bg-muted text-sm md:col-span-5"
          />

          <select
            aria-label="Asignatura de la tarea"
            value={subjectId}
            onChange={(e) => setCustomSubjectId(e.target.value)}
            className="siga-focus h-10 rounded-xl bg-muted px-3 text-xs font-medium text-foreground outline-none md:col-span-3"
          >
            <option value="">General</option>
            {subjects.map((s) => (
              <option key={s.curriculumSubjectId} value={s.curriculumSubjectId}>
                {s.subjectName}
              </option>
            ))}
          </select>

          <Input
            type="date"
            aria-label="Fecha límite"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-10 rounded-xl border-0 bg-muted text-xs md:col-span-2"
          />

          <select
            aria-label="Prioridad"
            value={priority}
            onChange={(e) => setPriority(e.target.value as StudyTaskPriority)}
            className="siga-focus h-10 rounded-xl bg-muted px-3 text-xs font-medium text-foreground outline-none md:col-span-2"
          >
            {STUDY_TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                Prioridad: {STUDY_TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>

          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1200}
            placeholder="Notas o recursos opcionales (página del libro, tema, indicaciones...)"
            className="h-9 rounded-xl border-0 bg-muted text-xs md:col-span-9"
          />

          <button
            type="submit"
            className="siga-primary siga-focus inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white md:col-span-3"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Agregar a la agenda</span>
          </button>
        </form>

        {/* Sugerencias rápidas desde evaluaciones reales */}
        {pendingEvalsToImport.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
            <span className="text-[11.5px] font-semibold text-muted-foreground">
              Importar evaluación próxima:
            </span>
            {pendingEvalsToImport.slice(0, 3).map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onImportEvaluationToAgenda(ev)}
                className="siga-focus inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
              >
                <CalendarPlus className="size-3.5 text-[var(--fy-mark)]" />
                <span className="max-w-[200px] truncate">
                  {ev.title} ({formatDueDate(ev.scheduledDate)})
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </AppCard>

      {/* Filtros y alternador Kanban / Lista */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-card p-1 shadow-[var(--fy-shadow)]">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={cn(
                "siga-focus inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "kanban"
                  ? "siga-primary text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Columns3 className="size-3.5" aria-hidden="true" />
              <span>Tablero</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "siga-focus inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "list"
                  ? "siga-primary text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ListTodo className="size-3.5" aria-hidden="true" />
              <span>Lista</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1">
            {(["all", "high", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={cn(
                  "siga-focus h-9 rounded-full px-3.5 text-xs font-semibold transition-colors",
                  priorityFilter === p
                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                    : "bg-card text-muted-foreground shadow-[var(--fy-shadow)] hover:text-foreground"
                )}
              >
                {p === "all" ? "Todas" : STUDY_TASK_PRIORITY_LABELS[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en tu agenda..."
            className="h-9 rounded-full border-0 bg-card pl-9 text-xs shadow-[var(--fy-shadow)]"
          />
        </div>
      </div>

      {/* Contenido: Kanban 3 columnas o Lista */}
      {viewMode === "kanban" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {STUDY_TASK_STATUSES.map((statusKey) => {
            const colTasks = filteredTasks.filter(
              (t) => t.status === statusKey
            );
            return (
              <AppCard key={statusKey} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    {STUDY_TASK_STATUS_LABELS[statusKey]}
                  </span>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <div className="rounded-[14px] bg-muted/60 px-4 py-8 text-center text-xs text-muted-foreground">
                    Sin tareas en esta columna.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {colTasks.map(renderTaskCard)}
                  </div>
                )}
              </AppCard>
            );
          })}
        </div>
      ) : (
        <AppCard>
          {filteredTasks.length === 0 ? (
            <div className="rounded-[16px] bg-muted p-10 text-center text-sm text-muted-foreground">
              No hay tareas registradas para este filtro. Crea una arriba o
              importa tus evaluaciones próximas.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredTasks.map(renderTaskCard)}
            </div>
          )}
        </AppCard>
      )}
    </div>
  );
}
