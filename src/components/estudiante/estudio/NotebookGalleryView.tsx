"use client";

import * as React from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Calculator,
  FlaskConical,
  FolderOpen,
  Globe,
  Laptop,
  Lightbulb,
  ListFilter,
  MoreVertical,
  Pencil,
  PenTool,
  Plus,
  Rocket,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  STUDY_NOTEBOOK_ICONS,
  STUDY_NOTEBOOK_ICON_LABELS,
  type StudyNotebookIcon,
  type StudyNotebookItem,
  type StudySubjectOption,
} from "@/lib/validators/study-zone";

const ICON_CONFIG: Record<
  StudyNotebookIcon,
  {
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    tintClass: string;
  }
> = {
  notebook: {
    Icon: BookOpen,
    tintClass: "bg-[var(--fy-soft)] text-[var(--fy-mark)]",
  },
  laptop: {
    Icon: Laptop,
    tintClass: "bg-sky-100 text-sky-700",
  },
  calculator: {
    Icon: Calculator,
    tintClass: "bg-amber-100 text-amber-700",
  },
  chart: {
    Icon: BarChart3,
    tintClass: "bg-emerald-100 text-emerald-700",
  },
  flask: {
    Icon: FlaskConical,
    tintClass: "bg-violet-100 text-violet-700",
  },
  briefcase: {
    Icon: Briefcase,
    tintClass: "bg-indigo-100 text-indigo-700",
  },
  lightbulb: {
    Icon: Lightbulb,
    tintClass: "bg-yellow-100 text-yellow-700",
  },
  rocket: {
    Icon: Rocket,
    tintClass: "bg-rose-100 text-rose-700",
  },
  globe: {
    Icon: Globe,
    tintClass: "bg-teal-100 text-teal-700",
  },
  award: {
    Icon: Award,
    tintClass: "bg-orange-100 text-orange-700",
  },
  pen: {
    Icon: PenTool,
    tintClass: "bg-pink-100 text-pink-700",
  },
  folder: {
    Icon: FolderOpen,
    tintClass: "bg-muted text-foreground",
  },
};

export function NotebookIconBadge({
  icon,
  size = "md",
}: {
  icon: StudyNotebookIcon;
  size?: "sm" | "md";
}) {
  const cfg = ICON_CONFIG[icon] ?? ICON_CONFIG.notebook;
  const Icon = cfg.Icon;
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center",
        size === "sm" ? "size-8 rounded-xl" : "size-11 rounded-2xl",
        cfg.tintClass
      )}
    >
      <Icon
        className={size === "sm" ? "size-4" : "size-5"}
        aria-hidden={true}
      />
    </span>
  );
}

function formatNotebookDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "Hoy";
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export interface NotebookSummaryStats {
  sourceCount: number;
  deckCount: number;
  taskCount: number;
  lastActivityIso: string;
}

export interface NotebookGalleryViewProps {
  notebooks: StudyNotebookItem[];
  subjects: StudySubjectOption[];
  generalStats: NotebookSummaryStats;
  statsByNotebookId: Record<string, NotebookSummaryStats>;
  onOpenNotebook: (notebookId: string | null) => void;
  onCreateNotebook: (input: {
    title: string;
    icon: StudyNotebookIcon;
    curriculumSubjectId: string | null;
  }) => StudyNotebookItem;
  onUpdateNotebook: (notebook: StudyNotebookItem) => void;
  onDeleteNotebook: (notebookId: string) => void;
}

type SortMode = "recent" | "alpha" | "sources";

const SORT_LABELS: Record<SortMode, string> = {
  recent: "Recientes",
  alpha: "A – Z",
  sources: "Más fuentes",
};

export function NotebookGalleryView({
  notebooks,
  subjects,
  generalStats,
  statsByNotebookId,
  onOpenNotebook,
  onCreateNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
}: NotebookGalleryViewProps) {
  const [sortMode, setSortMode] = React.useState<SortMode>("recent");
  const [search, setSearch] = React.useState("");
  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);

  // Modal de crear / editar cuaderno
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingNotebook, setEditingNotebook] =
    React.useState<StudyNotebookItem | null>(null);
  const [formTitle, setFormTitle] = React.useState("");
  const [formIcon, setFormIcon] = React.useState<StudyNotebookIcon>("notebook");
  const [formSubjectId, setFormSubjectId] = React.useState<string>("");

  // Modal de confirmación al eliminar
  const [deletingNotebook, setDeletingNotebook] =
    React.useState<StudyNotebookItem | null>(null);

  // Cerrar menú contextual al hacer clic fuera o presionar Escape
  React.useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = () => setOpenMenuId(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  const subjectMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const s of subjects) {
      map.set(s.curriculumSubjectId, s.subjectName);
    }
    return map;
  }, [subjects]);

  const cycleSort = () => {
    setSortMode((prev) =>
      prev === "recent" ? "alpha" : prev === "alpha" ? "sources" : "recent"
    );
  };

  const openCreateModal = () => {
    setEditingNotebook(null);
    setFormTitle("");
    setFormIcon("notebook");
    setFormSubjectId("");
    setEditorOpen(true);
  };

  const openEditModal = (nb: StudyNotebookItem) => {
    setOpenMenuId(null);
    setEditingNotebook(nb);
    setFormTitle(nb.title);
    setFormIcon(nb.icon);
    setFormSubjectId(nb.curriculumSubjectId ?? "");
    setEditorOpen(true);
  };

  const handleSubmitEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) return;

    if (editingNotebook) {
      onUpdateNotebook({
        ...editingNotebook,
        title: cleanTitle.slice(0, 120),
        icon: formIcon,
        curriculumSubjectId: formSubjectId || null,
        updatedAt: new Date().toISOString(),
      });
      setEditorOpen(false);
    } else {
      const created = onCreateNotebook({
        title: cleanTitle.slice(0, 120),
        icon: formIcon,
        curriculumSubjectId: formSubjectId || null,
      });
      setEditorOpen(false);
      onOpenNotebook(created.id);
    }
  };

  const q = search.trim().toLowerCase();
  const visibleNotebooks = React.useMemo(() => {
    const filtered = q
      ? notebooks.filter((nb) => {
          const subjectLabel = nb.curriculumSubjectId
            ? (subjectMap.get(nb.curriculumSubjectId) ?? "")
            : "";
          return `${nb.title} ${subjectLabel}`.toLowerCase().includes(q);
        })
      : notebooks;

    return [...filtered].sort((a, b) => {
      if (sortMode === "alpha") {
        return a.title.localeCompare(b.title, "es");
      }
      if (sortMode === "sources") {
        const countA = statsByNotebookId[a.id]?.sourceCount ?? 0;
        const countB = statsByNotebookId[b.id]?.sourceCount ?? 0;
        if (countB !== countA) return countB - countA;
      }
      const timeA = statsByNotebookId[a.id]?.lastActivityIso ?? a.updatedAt;
      const timeB = statsByNotebookId[b.id]?.lastActivityIso ?? b.updatedAt;
      return timeB.localeCompare(timeA);
    });
  }, [notebooks, q, sortMode, statsByNotebookId, subjectMap]);

  const showGeneralCard =
    !q || "cuaderno general".includes(q) || "general".includes(q);

  return (
    <div className="flex flex-col gap-5">
      {/* Cabecera estilo Google NotebookLM: "Cuadernos recientes" + "+ Nuevo cuaderno" */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Cuadernos recientes
          </h2>
          <button
            type="button"
            onClick={cycleSort}
            title="Cambiar orden de los cuadernos"
            className="siga-focus inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-xs font-medium text-muted-foreground shadow-[var(--fy-shadow)] transition-colors hover:text-foreground"
          >
            <ListFilter className="size-3.5" aria-hidden="true" />
            <span>{SORT_LABELS[sortMode]}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {notebooks.length >= 3 ? (
            <div className="relative w-48 sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar cuaderno..."
                className="h-9 rounded-full border-0 bg-card pl-8 text-xs shadow-[var(--fy-shadow)]"
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={openCreateModal}
            className="siga-primary siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Nuevo cuaderno</span>
          </button>
        </div>
      </div>

      {/* Cuadrícula de Cuadernos Dinámicos adaptada al diseño sólido de S.I.G.A. */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {/* 1. Cuaderno General (siempre disponible) */}
        {showGeneralCard ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenNotebook(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenNotebook(null);
              }
            }}
            className="siga-focus group relative flex min-h-[156px] cursor-pointer flex-col justify-between rounded-[20px] bg-card p-4 text-left shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)]/55"
          >
            <div className="flex items-start justify-between gap-2">
              <NotebookIconBadge icon="notebook" />
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                Principal
              </span>
            </div>

            <div className="mt-4">
              <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                Cuaderno General
              </h3>
              <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                {formatNotebookDate(generalStats.lastActivityIso)} ·{" "}
                {generalStats.sourceCount}{" "}
                {generalStats.sourceCount === 1 ? "fuente" : "fuentes"}
              </p>
            </div>
          </div>
        ) : null}

        {/* 2. Cuadernos dinámicos creados por el estudiante */}
        {visibleNotebooks.map((nb) => {
          const stats = statsByNotebookId[nb.id] ?? {
            sourceCount: 0,
            deckCount: 0,
            taskCount: 0,
            lastActivityIso: nb.updatedAt,
          };
          const linkedSubject = nb.curriculumSubjectId
            ? subjectMap.get(nb.curriculumSubjectId)
            : null;
          const menuOpen = openMenuId === nb.id;

          return (
            <div
              key={nb.id}
              role="button"
              tabIndex={0}
              onClick={() => onOpenNotebook(nb.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenNotebook(nb.id);
                }
              }}
              className="siga-focus group relative flex min-h-[156px] cursor-pointer flex-col justify-between rounded-[20px] bg-card p-4 text-left shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)]/55"
            >
              <div className="flex items-start justify-between gap-2">
                <NotebookIconBadge icon={nb.icon} />

                <div
                  className="relative"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label={`Opciones de ${nb.title}`}
                    aria-expanded={menuOpen}
                    onClick={() =>
                      setOpenMenuId((prev) => (prev === nb.id ? null : nb.id))
                    }
                    className="siga-focus grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <MoreVertical className="size-4" aria-hidden="true" />
                  </button>

                  {menuOpen ? (
                    <div
                      role="menu"
                      className="absolute top-9 right-0 z-20 w-44 rounded-2xl bg-card p-1.5 shadow-[var(--fy-shadow-lg)] ring-1 ring-border/60"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openEditModal(nb)}
                        className="siga-focus flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <Pencil className="size-3.5 text-muted-foreground" />
                        <span>Editar cuaderno</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          setDeletingNotebook(nb);
                        }}
                        className="siga-focus flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="mt-4">
                <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                  {nb.title}
                </h3>
                {linkedSubject ? (
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--fy-text)]">
                    {linkedSubject}
                  </p>
                ) : null}
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  {formatNotebookDate(stats.lastActivityIso)} ·{" "}
                  {stats.sourceCount}{" "}
                  {stats.sourceCount === 1 ? "fuente" : "fuentes"}
                </p>
              </div>
            </div>
          );
        })}

        {/* 3. Tarjeta rápida para crear un nuevo cuaderno libre */}
        <button
          type="button"
          onClick={openCreateModal}
          className="siga-focus flex min-h-[156px] flex-col items-center justify-center gap-2.5 rounded-[20px] border-2 border-dashed border-border/80 bg-muted/50 p-4 text-center transition-colors hover:border-[var(--fy-700)]/50 hover:bg-[var(--fy-soft)]/50"
        >
          <span className="grid size-11 place-items-center rounded-2xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            <Plus className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Crear nuevo cuaderno
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              Para cualquier materia, proyecto o tema libre
            </p>
          </div>
        </button>
      </div>

      {/* Mensaje cuando el filtro de búsqueda no arroja coincidencias */}
      {q && !showGeneralCard && visibleNotebooks.length === 0 ? (
        <div className="rounded-[20px] bg-card p-8 text-center shadow-[var(--fy-shadow)]">
          <p className="text-sm font-semibold text-foreground">
            No encontramos cuadernos con «{search}»
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Prueba con otro término o crea un cuaderno nuevo con ese tema.
          </p>
        </div>
      ) : null}

      {/* MODAL: CREAR O EDITAR CUADERNO */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-md rounded-[24px]">
          <DialogHeader>
            <DialogTitle>
              {editingNotebook ? "Editar cuaderno" : "Nuevo cuaderno"}
            </DialogTitle>
            <DialogDescription>
              Organiza tus fuentes, chat, flashcards y mapas mentales por el
              tema, proyecto o materia que prefieras.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitEditor} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="notebook-title-input"
                className="text-xs font-semibold text-foreground"
              >
                Nombre del cuaderno
              </label>
              <Input
                id="notebook-title-input"
                autoFocus
                required
                maxLength={120}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ej.: Proyecto Galileo, Repaso Gauss-Jordan, Pasantía..."
                className="h-10 rounded-xl bg-muted border-0 text-sm"
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-foreground">
                Ícono del cuaderno
              </span>
              <div className="grid grid-cols-6 gap-2">
                {STUDY_NOTEBOOK_ICONS.map((iconKey) => {
                  const selected = formIcon === iconKey;
                  return (
                    <button
                      key={iconKey}
                      type="button"
                      title={STUDY_NOTEBOOK_ICON_LABELS[iconKey]}
                      aria-label={STUDY_NOTEBOOK_ICON_LABELS[iconKey]}
                      onClick={() => setFormIcon(iconKey)}
                      className={cn(
                        "siga-focus flex flex-col items-center justify-center rounded-2xl p-1.5 transition-all",
                        selected
                          ? "bg-[var(--fy-soft)] ring-2 ring-[var(--fy-700)]"
                          : "bg-muted/60 hover:bg-muted"
                      )}
                    >
                      <NotebookIconBadge icon={iconKey} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>

            {subjects.length > 0 ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="notebook-subject-select"
                  className="text-xs font-semibold text-foreground"
                >
                  Vincular a una asignatura{" "}
                  <span className="font-normal text-muted-foreground">
                    (opcional)
                  </span>
                </label>
                <select
                  id="notebook-subject-select"
                  value={formSubjectId}
                  onChange={(e) => setFormSubjectId(e.target.value)}
                  className="siga-focus h-10 w-full rounded-xl bg-muted px-3 text-xs font-medium text-foreground"
                >
                  <option value="">Tema libre (sin asignatura fija)</option>
                  {subjects.map((sub) => (
                    <option
                      key={sub.curriculumSubjectId}
                      value={sub.curriculumSubjectId}
                    >
                      {sub.subjectName}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Si lo vinculas, verás sus evaluaciones próximas dentro de las
                  fuentes del cuaderno.
                </p>
              </div>
            ) : null}

            <DialogFooter className="gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="siga-focus h-9 rounded-full bg-muted px-4 text-xs font-semibold text-foreground hover:opacity-85"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={formTitle.trim().length === 0}
                className="siga-primary siga-focus h-9 rounded-full px-5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {editingNotebook ? "Guardar cambios" : "Crear y abrir"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: CONFIRMAR ELIMINACIÓN */}
      <Dialog
        open={deletingNotebook !== null}
        onOpenChange={(open) => !open && setDeletingNotebook(null)}
      >
        <DialogContent className="max-w-sm rounded-[24px]">
          <DialogHeader>
            <DialogTitle>¿Eliminar este cuaderno?</DialogTitle>
            <DialogDescription>
              El cuaderno «{deletingNotebook?.title}» se quitará de tu lista.
              Tus fuentes, mazos de flashcards y tareas no se perderán: pasarán
              automáticamente al Cuaderno General.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeletingNotebook(null)}
              className="siga-focus h-9 rounded-full bg-muted px-4 text-xs font-semibold text-foreground"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (deletingNotebook) {
                  onDeleteNotebook(deletingNotebook.id);
                  setDeletingNotebook(null);
                }
              }}
              className="siga-focus h-9 rounded-full bg-destructive px-4 text-xs font-semibold text-white hover:opacity-90"
            >
              Sí, eliminar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
