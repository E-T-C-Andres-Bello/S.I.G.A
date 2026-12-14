"use client";

import * as React from "react";
import {
  ArrowLeft,
  PanelLeftOpen,
  PanelRightOpen,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  buildOfflineMindMapFromSources,
  normalizeMindMapPayload,
} from "@/features/estudio/mind-map-utils";
import type { Sm2Rating } from "@/features/estudio/sm2";
import type {
  StudyArtifactItem,
  StudyFlashcardDeckItem,
  StudyFlashcardItem,
  StudyMindMapPayload,
  StudyNotebookChatMessage,
  StudyNotebookIcon,
  StudyNotebookItem,
  StudyNoteItem,
  StudyNoteSourceKind,
  StudyNoteSourceMeta,
  StudySubjectOption,
  StudyTaskItem,
  StudyTaskPriority,
  StudyUpcomingEvaluationOption,
} from "@/lib/validators/study-zone";
import {
  NotebookCenterPane,
  type ActiveNotebookContextSource,
} from "./NotebookCenterPane";
import {
  NotebookGalleryView,
  NotebookIconBadge,
  type NotebookSummaryStats,
} from "./NotebookGalleryView";
import { NotebookMindMapViewer } from "./NotebookMindMapViewer";
import { NotebookSourcesPane } from "./NotebookSourcesPane";
import { NotebookStudioPane, type StudioBusyKey } from "./NotebookStudioPane";
import { StudyAgendaTab } from "./StudyAgendaTab";
import { StudyFlashcardsTab } from "./StudyFlashcardsTab";

export interface StudyNotebookStudioViewProps {
  studentName: string;
  subjects: StudySubjectOption[];
  upcomingEvaluations: StudyUpcomingEvaluationOption[];
  importedEvaluationIds: Set<string>;
  notebooks: StudyNotebookItem[];
  tasks: StudyTaskItem[];
  decks: StudyFlashcardDeckItem[];
  flashcards: StudyFlashcardItem[];
  notes: StudyNoteItem[];
  artifacts: StudyArtifactItem[];
  chatByNotebook: Record<string, StudyNotebookChatMessage[]>;
  isOnline: boolean;
  aiQuotaRemaining: number;
  aiQuotaLimit: number;
  onCreateNotebook: (input: {
    title: string;
    icon: StudyNotebookIcon;
    curriculumSubjectId: string | null;
  }) => StudyNotebookItem;
  onUpdateNotebook: (notebook: StudyNotebookItem) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onUpdateChatHistory: (
    notebookKey: string,
    messages: StudyNotebookChatMessage[]
  ) => void;
  onConsumeAiQuota: (remaining: number) => void;
  onCreateTask: (input: {
    title: string;
    curriculumSubjectId: string | null;
    notebookId?: string | null;
    dueDate: string | null;
    priority: StudyTaskPriority;
    notes: string;
  }) => void;
  onBatchCreateTasks: (
    tasks: Array<{
      curriculumSubjectId: string | null;
      notebookId?: string | null;
      title: string;
      notes: string;
      dueDate: string | null;
      priority: StudyTaskPriority;
      subtasks: string[];
    }>
  ) => void;
  onUpdateTask: (task: StudyTaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onImportEvaluationToAgenda: (
    ev: StudyUpcomingEvaluationOption,
    notebookId?: string | null
  ) => void;
  onCreateDeck: (input: {
    title: string;
    description: string;
    curriculumSubjectId: string | null;
    notebookId?: string | null;
  }) => string;
  onDeleteDeck: (deckId: string) => void;
  onCreateCard: (input: {
    deckId: string;
    frontText: string;
    backText: string;
    hintText: string;
  }) => void;
  onBatchAddCards: (
    deckId: string,
    cards: Array<{ frontText: string; backText: string; hintText: string }>
  ) => void;
  onReviewCard: (card: StudyFlashcardItem, rating: Sm2Rating) => void;
  onDeleteCard: (cardId: string) => void;
  onCreateSource: (input: {
    title: string;
    notesBody: string;
    curriculumSubjectId: string | null;
    notebookId?: string | null;
    sourceKind: StudyNoteSourceKind;
    sourceMeta?: StudyNoteSourceMeta;
    cuesText?: string;
    summaryText?: string;
  }) => StudyNoteItem;
  onSaveSource: (note: StudyNoteItem) => void;
  onDeleteSource: (noteId: string) => void;
  onSaveArtifact: (input: {
    curriculumSubjectId: string | null;
    notebookId?: string | null;
    artifactType: "mind_map" | "study_guide";
    title: string;
    payload: StudyMindMapPayload;
    sourceIds: string[];
  }) => StudyArtifactItem;
  onDeleteArtifact: (artifactId: string) => void;
}

type OpenedNotebookRef =
  | null
  | { kind: "general" }
  | { kind: "custom"; id: string };

export function StudyNotebookStudioView({
  studentName,
  subjects,
  upcomingEvaluations,
  importedEvaluationIds,
  notebooks,
  tasks,
  decks,
  flashcards,
  notes,
  artifacts,
  chatByNotebook,
  isOnline,
  aiQuotaRemaining,
  aiQuotaLimit,
  onCreateNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
  onUpdateChatHistory,
  onConsumeAiQuota,
  onCreateTask,
  onBatchCreateTasks,
  onUpdateTask,
  onDeleteTask,
  onImportEvaluationToAgenda,
  onCreateDeck,
  onDeleteDeck,
  onCreateCard,
  onBatchAddCards,
  onReviewCard,
  onDeleteCard,
  onCreateSource,
  onSaveSource,
  onDeleteSource,
  onSaveArtifact,
  onDeleteArtifact,
}: StudyNotebookStudioViewProps) {
  // null = Galería "Cuadernos recientes"; general / custom = Espacio de 3 paneles abierto
  const [openedNotebook, setOpenedNotebook] =
    React.useState<OpenedNotebookRef>(null);

  // Colapsado en escritorio y navegación 3-paneles en móvil
  const [leftCollapsed, setLeftCollapsed] = React.useState(false);
  const [rightCollapsed, setRightCollapsed] = React.useState(false);
  const [mobilePane, setMobilePane] = React.useState<
    "sources" | "center" | "studio"
  >("center");

  // Estado del panel central
  const [centerMode, setCenterMode] = React.useState<"chat" | "source">("chat");
  const [openedSourceId, setOpenedSourceId] = React.useState<string | null>(
    null
  );

  // Checkboxes de fuentes desmarcadas (por defecto TODAS las fuentes del cuaderno están activas)
  const [uncheckedSourceIds, setUncheckedSourceIds] = React.useState<
    Set<string>
  >(() => new Set());
  const [selectedEvalIds, setSelectedEvalIds] = React.useState<Set<string>>(
    () => new Set()
  );

  // Estados ocupados de IA
  const [chatBusy, setChatBusy] = React.useState(false);
  const [studioBusy, setStudioBusy] = React.useState<StudioBusyKey>(null);
  const [summarizingSource, setSummarizingSource] = React.useState(false);

  // Visores / Modales del Studio (Flashcards, Agenda, Mapa Mental)
  const [activeModal, setActiveModal] = React.useState<
    | null
    | { kind: "flashcards" }
    | { kind: "agenda" }
    | { kind: "mind_map"; artifact: StudyArtifactItem }
  >(null);

  // Calcular estadísticas resumidas para la Galería de Cuadernos
  const { generalStats, statsByNotebookId } = React.useMemo(() => {
    const nowFallback = new Date().toISOString();
    const map: Record<string, NotebookSummaryStats> = {};

    for (const nb of notebooks) {
      map[nb.id] = {
        sourceCount: 0,
        deckCount: 0,
        taskCount: 0,
        lastActivityIso: nb.updatedAt,
      };
    }

    const general: NotebookSummaryStats = {
      sourceCount: 0,
      deckCount: 0,
      taskCount: 0,
      lastActivityIso: "",
    };

    const bump = (
      nbId: string | null,
      field: "sourceCount" | "deckCount" | "taskCount",
      updatedAt: string
    ) => {
      const target = nbId && map[nbId] ? map[nbId] : general;
      target[field] += 1;
      if (!target.lastActivityIso || updatedAt > target.lastActivityIso) {
        target.lastActivityIso = updatedAt;
      }
    };

    for (const n of notes) bump(n.notebookId, "sourceCount", n.updatedAt);
    for (const d of decks) bump(d.notebookId, "deckCount", d.updatedAt);
    for (const t of tasks) bump(t.notebookId, "taskCount", t.updatedAt);

    if (!general.lastActivityIso) {
      general.lastActivityIso = nowFallback;
    }

    return { generalStats: general, statsByNotebookId: map };
  }, [notebooks, notes, decks, tasks]);

  // Resolver cuaderno activo cuando el estudiante entra al espacio de 3 paneles
  const activeCustomNotebook = React.useMemo(() => {
    if (openedNotebook?.kind !== "custom") return null;
    return notebooks.find((nb) => nb.id === openedNotebook.id) ?? null;
  }, [openedNotebook, notebooks]);

  const activeNotebookId: string | null = activeCustomNotebook?.id ?? null;
  const activeSubjectId: string | null =
    activeCustomNotebook?.curriculumSubjectId ?? null;
  const notebookKey = activeNotebookId ?? "__general__";
  const notebookLabel = activeCustomNotebook?.title ?? "Cuaderno General";
  const notebookIcon: StudyNotebookIcon =
    activeCustomNotebook?.icon ?? "notebook";

  const linkedSubjectName = React.useMemo(() => {
    if (!activeSubjectId) return null;
    return (
      subjects.find((s) => s.curriculumSubjectId === activeSubjectId)
        ?.subjectName ?? null
    );
  }, [activeSubjectId, subjects]);

  const validNotebookIds = React.useMemo(
    () => new Set(notebooks.map((nb) => nb.id)),
    [notebooks]
  );

  // Filtrar elementos pertenecientes al cuaderno abierto
  const belongsToActiveNotebook = React.useCallback(
    (itemNotebookId: string | null) => {
      if (activeNotebookId) {
        return itemNotebookId === activeNotebookId;
      }
      // Cuaderno General agrupa todo lo que no está asignado a un cuaderno personalizado activo
      return !itemNotebookId || !validNotebookIds.has(itemNotebookId);
    },
    [activeNotebookId, validNotebookIds]
  );

  const notebookSources = React.useMemo(
    () => notes.filter((n) => belongsToActiveNotebook(n.notebookId)),
    [notes, belongsToActiveNotebook]
  );

  const notebookEvaluations = React.useMemo(
    () =>
      activeSubjectId
        ? upcomingEvaluations.filter(
            (e) => e.curriculumSubjectId === activeSubjectId
          )
        : upcomingEvaluations,
    [upcomingEvaluations, activeSubjectId]
  );

  const notebookDecks = React.useMemo(
    () => decks.filter((d) => belongsToActiveNotebook(d.notebookId)),
    [decks, belongsToActiveNotebook]
  );

  const notebookDeckIds = React.useMemo(
    () => new Set(notebookDecks.map((d) => d.id)),
    [notebookDecks]
  );

  const notebookFlashcards = React.useMemo(
    () => flashcards.filter((c) => notebookDeckIds.has(c.deckId)),
    [flashcards, notebookDeckIds]
  );

  const notebookTasks = React.useMemo(
    () => tasks.filter((t) => belongsToActiveNotebook(t.notebookId)),
    [tasks, belongsToActiveNotebook]
  );

  const notebookArtifacts = React.useMemo(
    () => artifacts.filter((a) => belongsToActiveNotebook(a.notebookId)),
    [artifacts, belongsToActiveNotebook]
  );

  const selectedSourceIds = React.useMemo(() => {
    const out = new Set<string>();
    for (const s of notebookSources) {
      if (!uncheckedSourceIds.has(s.id)) out.add(s.id);
    }
    return out;
  }, [notebookSources, uncheckedSourceIds]);

  const openedSource = React.useMemo(
    () => notebookSources.find((s) => s.id === openedSourceId) ?? null,
    [notebookSources, openedSourceId]
  );

  // Construir arreglo indexado de fuentes activas para Chat, Plan IA y Mapa Mental
  const activeContextSources: ActiveNotebookContextSource[] =
    React.useMemo(() => {
      const list: ActiveNotebookContextSource[] = [];
      for (const s of notebookSources) {
        if (!selectedSourceIds.has(s.id)) continue;
        const body = [s.cuesText, s.notesBody, s.summaryText]
          .filter((x) => x.trim().length > 0)
          .join("\n\n")
          .slice(0, 3200);
        if (!body && !s.title) continue;
        list.push({
          index: list.length + 1,
          id: s.id,
          title: s.title,
          kind: s.sourceKind,
          excerpt: body || s.title,
          noteRef: s,
        });
      }
      for (const ev of notebookEvaluations) {
        if (!selectedEvalIds.has(ev.id)) continue;
        list.push({
          index: list.length + 1,
          id: `eval:${ev.id}`,
          title: `Evaluación: ${ev.title}`,
          kind: "evaluacion",
          excerpt: `${ev.typeLabel} de ${ev.subjectName} programada para el ${ev.scheduledDate} (${ev.weightPercent}%).`,
        });
      }
      return list.slice(0, 12);
    }, [
      notebookSources,
      selectedSourceIds,
      notebookEvaluations,
      selectedEvalIds,
    ]);

  // Guion combinado para "Escuchar Resumen" 100 % offline
  const audioScriptText = React.useMemo(() => {
    return activeContextSources
      .map(
        (s) =>
          `${s.title}. ${s.noteRef?.summaryText || s.noteRef?.cuesText || s.excerpt.slice(0, 900)}`
      )
      .join(" . ");
  }, [activeContextSources]);

  const chatMessages = chatByNotebook[notebookKey] ?? [];

  const handleOpenNotebookFromGallery = (notebookId: string | null) => {
    setOpenedNotebook(
      notebookId ? { kind: "custom", id: notebookId } : { kind: "general" }
    );
    setOpenedSourceId(null);
    setCenterMode("chat");
    setMobilePane("center");
  };

  // Si todavía estamos en la Galería (o el cuaderno personalizado fue eliminado)
  if (
    openedNotebook === null ||
    (openedNotebook.kind === "custom" && !activeCustomNotebook)
  ) {
    return (
      <NotebookGalleryView
        notebooks={notebooks}
        subjects={subjects}
        generalStats={generalStats}
        statsByNotebookId={statsByNotebookId}
        onOpenNotebook={handleOpenNotebookFromGallery}
        onCreateNotebook={onCreateNotebook}
        onUpdateNotebook={onUpdateNotebook}
        onDeleteNotebook={onDeleteNotebook}
      />
    );
  }

  const handleToggleSourceSelection = (id: string) => {
    setUncheckedSourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAllSources = (selectAll: boolean) => {
    setUncheckedSourceIds((prev) => {
      const next = new Set(prev);
      for (const s of notebookSources) {
        if (selectAll) next.delete(s.id);
        else next.add(s.id);
      }
      return next;
    });
  };

  const handleToggleEvalSelection = (id: string) => {
    setSelectedEvalIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleOpenSource = (source: StudyNoteItem) => {
    setOpenedSourceId(source.id);
    setCenterMode("source");
    setMobilePane("center");
  };

  const handleJumpToSourceIndex = (sourceIndex: number) => {
    const target = activeContextSources.find((s) => s.index === sourceIndex);
    if (target?.noteRef) {
      handleOpenSource(target.noteRef);
    } else if (target) {
      toast.info(`${target.title}: ${target.excerpt}`);
    }
  };

  // MODO IA 1: Chat del Cuaderno con citas (Neon Function studyai -> n8n)
  const handleSendChatPrompt = async (question: string) => {
    if (chatBusy) return;
    if (!isOnline) {
      toast.error("El chat del cuaderno requiere conexión a internet.");
      return;
    }
    if (activeContextSources.length === 0) {
      toast.info("Marca al menos una fuente a la izquierda antes de preguntar.");
      return;
    }

    const userMsg: StudyNotebookChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...chatMessages, userMsg];
    onUpdateChatHistory(notebookKey, nextHistory);
    setCenterMode("chat");
    setMobilePane("center");
    setChatBusy(true);

    try {
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "notebook_chat",
          subjectName: linkedSubjectName ?? notebookLabel,
          question,
          sources: activeContextSources.map((s) => ({
            index: s.index,
            title: s.title,
            kind: s.kind,
            excerpt: s.excerpt,
          })),
          history: chatMessages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content.slice(0, 800),
          })),
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok) {
        toast.error(
          body?.message ?? "No se pudo obtener respuesta del cuaderno."
        );
        return;
      }

      const citations = Array.isArray(body.citations)
        ? body.citations.map(
            (c: { sourceIndex: number; quote?: string }) => {
              const matched = activeContextSources.find(
                (s) => s.index === c.sourceIndex
              );
              return {
                sourceIndex: c.sourceIndex,
                sourceId: matched?.id,
                sourceTitle: matched?.title,
                quote: c.quote ?? "",
              };
            }
          )
        : [];

      const assistantMsg: StudyNotebookChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: body.answer,
        citations,
        followUpQuestions: Array.isArray(body.followUpQuestions)
          ? body.followUpQuestions
          : [],
        createdAt: new Date().toISOString(),
      };
      onUpdateChatHistory(notebookKey, [...nextHistory, assistantMsg]);
      if (typeof body.remainingQuota === "number") {
        onConsumeAiQuota(body.remainingQuota);
      }
    } catch {
      toast.error("Error de conexión con el asistente del cuaderno.");
    } finally {
      setChatBusy(false);
    }
  };

  // MODO IA 2: Generar Flashcards desde fuentes marcadas
  const handleGenerateFlashcardsFromSources = async () => {
    if (studioBusy) return;
    const combinedText = activeContextSources
      .map((s) => `[${s.title}]\n${s.excerpt}`)
      .join("\n\n")
      .slice(0, 9800);

    if (combinedText.length < 30 || !isOnline) {
      setActiveModal({ kind: "flashcards" });
      return;
    }

    setStudioBusy("flashcards");
    try {
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate_flashcards",
          subjectName: linkedSubjectName ?? notebookLabel,
          topicTitle: activeContextSources[0]?.title ?? notebookLabel,
          sourceText: combinedText,
          cardCount: 8,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok || !Array.isArray(body.cards)) {
        toast.error(body?.message ?? "No se pudieron generar las tarjetas.");
        return;
      }
      const deckId = onCreateDeck({
        title: `Repaso · ${activeContextSources[0]?.title ?? notebookLabel}`.slice(
          0,
          110
        ),
        description: `Generado desde ${activeContextSources.length} fuentes del cuaderno`,
        curriculumSubjectId: activeSubjectId,
        notebookId: activeNotebookId,
      });
      onBatchAddCards(deckId, body.cards);
      if (typeof body.remainingQuota === "number") {
        onConsumeAiQuota(body.remainingQuota);
      }
      toast.success(
        `¡Mazo creado con ${body.cards.length} flashcards SM-2 listas para repasar!`
      );
      setActiveModal({ kind: "flashcards" });
    } catch {
      toast.error("No hubo respuesta del asistente en este momento.");
    } finally {
      setStudioBusy(null);
    }
  };

  // MODO IA 3: Generar Plan de Estudio → Tareas en Agenda
  const handleGenerateStudyPlanFromSources = async () => {
    if (studioBusy) return;
    if (activeContextSources.length === 0 || !isOnline) {
      setActiveModal({ kind: "agenda" });
      return;
    }
    setStudioBusy("study_plan");
    try {
      const nearestEvalDate = notebookEvaluations[0]?.scheduledDate ?? null;
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate_study_plan",
          subjectName: linkedSubjectName ?? notebookLabel,
          targetDate: nearestEvalDate,
          sources: activeContextSources.map((s) => ({
            index: s.index,
            title: s.title,
            kind: s.kind,
            excerpt: s.excerpt,
          })),
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok || !Array.isArray(body.tasks)) {
        toast.error(body?.message ?? "No se pudo crear el plan de estudio.");
        return;
      }
      onBatchCreateTasks(
        body.tasks.map(
          (t: {
            title: string;
            priority?: StudyTaskPriority;
            dueDate?: string | null;
            notes?: string;
            subtasks?: string[];
          }) => ({
            curriculumSubjectId: activeSubjectId,
            notebookId: activeNotebookId,
            title: t.title,
            priority: t.priority ?? "medium",
            dueDate: t.dueDate ?? nearestEvalDate,
            notes: t.notes ?? "",
            subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
          })
        )
      );
      if (typeof body.remainingQuota === "number") {
        onConsumeAiQuota(body.remainingQuota);
      }
      toast.success(
        `Plan de estudio agregado: ${body.tasks.length} tareas en tu Agenda.`
      );
      setActiveModal({ kind: "agenda" });
    } catch {
      toast.error("No hubo respuesta del asistente en este momento.");
    } finally {
      setStudioBusy(null);
    }
  };

  // MODO IA 4: Guía Cornell desde fuentes marcadas (o local sin conexión)
  const handleGenerateCornellGuide = async () => {
    if (studioBusy) return;
    const combined = activeContextSources
      .map((s) => `${s.title}:\n${s.excerpt}`)
      .join("\n\n")
      .slice(0, 11800);

    if (combined.length < 40) {
      toast.info(
        "Marca al menos una fuente con contenido para sintetizar una Guía Cornell."
      );
      return;
    }

    if (!isOnline) {
      const note = onCreateSource({
        title: `Guía Cornell · ${notebookLabel}`.slice(0, 120),
        notesBody: combined,
        curriculumSubjectId: activeSubjectId,
        notebookId: activeNotebookId,
        sourceKind: "cornell_note",
      });
      handleOpenSource(note);
      toast.success("Guía Cornell creada localmente (sin conexión).");
      return;
    }

    setStudioBusy("cornell_guide");
    try {
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "summarize_cornell",
          subjectName: linkedSubjectName ?? notebookLabel,
          noteTitle: `Guía de estudio · ${notebookLabel}`,
          notesBody: combined,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok) {
        toast.error(body?.message ?? "No se pudo sintetizar la guía Cornell.");
        return;
      }
      const created = onCreateSource({
        title: `Guía Cornell · ${activeContextSources[0]?.title ?? notebookLabel}`.slice(
          0,
          120
        ),
        notesBody: combined,
        cuesText: body.cuesText ?? "",
        summaryText: body.summaryText ?? "",
        curriculumSubjectId: activeSubjectId,
        notebookId: activeNotebookId,
        sourceKind: "cornell_note",
      });
      if (typeof body.remainingQuota === "number") {
        onConsumeAiQuota(body.remainingQuota);
      }
      handleOpenSource(created);
      toast.success("Guía Cornell creada y abierta en el editor (lista para PDF).");
    } catch {
      toast.error("No se pudo conectar con el asistente.");
    } finally {
      setStudioBusy(null);
    }
  };

  // MODO IA 5: Mapa Mental interactivo (con fallback determinista 100 % offline)
  const handleGenerateMindMap = async () => {
    if (studioBusy) return;
    const noteSources = activeContextSources
      .map((s) => s.noteRef)
      .filter((n): n is StudyNoteItem => Boolean(n));

    if (activeContextSources.length === 0) {
      toast.info(
        "Marca al menos una fuente en el panel izquierdo para crear el Mapa Mental."
      );
      return;
    }

    const createLocalFallback = () => {
      const fallback = buildOfflineMindMapFromSources(
        notebookLabel,
        noteSources.length > 0
          ? noteSources
          : activeContextSources.map((s) => ({
              id: s.id,
              title: s.title,
              cuesText: "",
              notesBody: s.excerpt,
              summaryText: "",
            }))
      );
      const saved = onSaveArtifact({
        curriculumSubjectId: activeSubjectId,
        notebookId: activeNotebookId,
        artifactType: "mind_map",
        title: `Mapa · ${fallback.rootTitle}`.slice(0, 120),
        payload: fallback,
        sourceIds: activeContextSources.map((s) => s.id),
      });
      setActiveModal({ kind: "mind_map", artifact: saved });
      toast.success("Mapa Mental estructurado localmente desde tus fuentes.");
    };

    if (!isOnline) {
      createLocalFallback();
      return;
    }

    setStudioBusy("mind_map");
    try {
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate_mind_map",
          subjectName: linkedSubjectName ?? notebookLabel,
          topicTitle: activeContextSources[0]?.title ?? notebookLabel,
          sources: activeContextSources.map((s) => ({
            index: s.index,
            title: s.title,
            kind: s.kind,
            excerpt: s.excerpt,
          })),
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok) {
        if (res.status === 503) {
          createLocalFallback();
          return;
        }
        toast.error(body?.message ?? "No se pudo generar el Mapa Mental.");
        return;
      }
      const normalized = normalizeMindMapPayload(
        {
          rootTitle: body.rootTitle,
          generatedBy: "ai",
          branches: body.branches,
        },
        notebookLabel
      );
      const saved = onSaveArtifact({
        curriculumSubjectId: activeSubjectId,
        notebookId: activeNotebookId,
        artifactType: "mind_map",
        title: `Mapa · ${normalized.rootTitle}`.slice(0, 120),
        payload: normalized,
        sourceIds: activeContextSources.map((s) => s.id),
      });
      if (typeof body.remainingQuota === "number") {
        onConsumeAiQuota(body.remainingQuota);
      }
      setActiveModal({ kind: "mind_map", artifact: saved });
      toast.success("Mapa Mental interactivo creado y guardado.");
    } catch {
      createLocalFallback();
    } finally {
      setStudioBusy(null);
    }
  };

  // Sintetizar una fuente abierta en el editor central
  const handleSummarizeSingleSource = async (note: StudyNoteItem) => {
    if (summarizingSource || !isOnline) return;
    if (note.notesBody.trim().length < 40) {
      toast.info("Escribe al menos 40 caracteres para sintetizar con IA.");
      return;
    }
    setSummarizingSource(true);
    try {
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "summarize_cornell",
          subjectName: linkedSubjectName ?? notebookLabel,
          noteTitle: note.title,
          notesBody: note.notesBody,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok) {
        toast.error(body?.message ?? "No se pudo sintetizar esta fuente.");
        return;
      }
      onSaveSource({
        ...note,
        cuesText: body.cuesText ?? note.cuesText,
        summaryText: body.summaryText ?? note.summaryText,
        sourceKind: "cornell_note",
        updatedAt: new Date().toISOString(),
      });
      if (typeof body.remainingQuota === "number") {
        onConsumeAiQuota(body.remainingQuota);
      }
      toast.success("Ideas clave y resumen Cornell actualizados.");
    } catch {
      toast.error("No se pudo conectar con el asistente.");
    } finally {
      setSummarizingSource(false);
    }
  };

  // Calcular anchos del grid de 3 columnas en escritorio según paneles colapsados
  const centerColSpan =
    leftCollapsed && rightCollapsed
      ? "lg:col-span-12"
      : leftCollapsed || rightCollapsed
        ? "lg:col-span-9"
        : "lg:col-span-6";

  return (
    <div className="flex flex-col gap-3.5">
      {/* Barra superior limpia del cuaderno abierto: Volver a Cuadernos + Identidad del Cuaderno */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setOpenedNotebook(null);
              setOpenedSourceId(null);
              setCenterMode("chat");
            }}
            className="siga-focus inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)]"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Cuadernos</span>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <NotebookIconBadge icon={notebookIcon} size="sm" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">
                {notebookLabel}
              </h2>
              {linkedSubjectName ? (
                <p className="truncate text-[11px] font-medium text-[var(--fy-text)]">
                  {linkedSubjectName}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Botones para reabrir paneles colapsados (escritorio) */}
        <div className="hidden items-center gap-1.5 lg:flex">
          {leftCollapsed ? (
            <button
              type="button"
              onClick={() => setLeftCollapsed(false)}
              className="siga-focus inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)]"
            >
              <PanelLeftOpen className="size-3.5 text-[var(--fy-mark)]" />
              <span>Fuentes ({activeContextSources.length})</span>
            </button>
          ) : null}
          {rightCollapsed ? (
            <button
              type="button"
              onClick={() => setRightCollapsed(false)}
              className="siga-focus inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)]"
            >
              <Sparkles className="size-3.5 text-[var(--fy-mark)]" />
              <span>Studio</span>
              <PanelRightOpen className="size-3.5" />
            </button>
          ) : null}
        </div>

        {/* Selector de panel en móvil/tablet */}
        <div className="inline-flex w-full rounded-full bg-card p-1 shadow-[var(--fy-shadow)] lg:hidden">
          {(
            [
              {
                id: "sources",
                label: `Fuentes (${activeContextSources.length})`,
              },
              { id: "center", label: "Espacio" },
              { id: "studio", label: "Studio" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setMobilePane(p.id)}
              className={cn(
                "siga-focus flex-1 rounded-full py-1.5 text-xs font-semibold transition-colors",
                mobilePane === p.id
                  ? "siga-primary text-white"
                  : "text-muted-foreground"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* GRID PRINCIPAL DE 3 PANELES ESTILO GOOGLE NOTEBOOKLM */}
      <div className="grid grid-cols-1 items-stretch gap-3.5 lg:grid-cols-12">
        {/* PANEL 1: FUENTES */}
        {!leftCollapsed ? (
          <div
            className={cn(
              "lg:col-span-3",
              mobilePane !== "sources" && "hidden lg:block"
            )}
          >
            <NotebookSourcesPane
              notebookLabel={notebookLabel}
              sources={notebookSources}
              evaluations={notebookEvaluations}
              selectedSourceIds={selectedSourceIds}
              selectedEvalIds={selectedEvalIds}
              activeSourceId={openedSource?.id ?? null}
              onToggleSourceSelection={handleToggleSourceSelection}
              onToggleAllSources={handleToggleAllSources}
              onToggleEvalSelection={handleToggleEvalSelection}
              onOpenSource={handleOpenSource}
              onAddSource={(input) =>
                onCreateSource({
                  ...input,
                  curriculumSubjectId: activeSubjectId,
                  notebookId: activeNotebookId,
                })
              }
              onDeleteSource={(id) => {
                onDeleteSource(id);
                if (openedSourceId === id) {
                  setOpenedSourceId(null);
                  setCenterMode("chat");
                }
              }}
              onCollapse={() => setLeftCollapsed(true)}
            />
          </div>
        ) : null}

        {/* PANEL 2: ESPACIO CENTRAL (CHAT CON CITAS / EDITOR CORNELL) */}
        <div
          className={cn(
            centerColSpan,
            mobilePane !== "center" && "hidden lg:block"
          )}
        >
          <NotebookCenterPane
            notebookLabel={notebookLabel}
            studentName={studentName}
            mode={centerMode}
            onChangeMode={setCenterMode}
            activeSources={activeContextSources}
            openedSource={openedSource}
            chatMessages={chatMessages}
            chatBusy={chatBusy}
            isOnline={isOnline}
            aiQuotaRemaining={aiQuotaRemaining}
            aiQuotaLimit={aiQuotaLimit}
            onSendChatPrompt={(q) => void handleSendChatPrompt(q)}
            onClearChat={() => onUpdateChatHistory(notebookKey, [])}
            onSaveAnswerAsNote={(title, content) => {
              const saved = onCreateSource({
                title,
                notesBody: content,
                curriculumSubjectId: activeSubjectId,
                notebookId: activeNotebookId,
                sourceKind: "cornell_note",
              });
              toast.success("Respuesta guardada como apunte en tus Fuentes.");
              handleOpenSource(saved);
            }}
            onJumpToSourceIndex={handleJumpToSourceIndex}
            onSaveSource={onSaveSource}
            onSummarizeSourceAi={handleSummarizeSingleSource}
            summarizingAi={summarizingSource}
          />
        </div>

        {/* PANEL 3: STUDIO (6 TARJETAS PRO + AUDIO OFFLINE + ARTEFACTOS) */}
        {!rightCollapsed ? (
          <div
            className={cn(
              "lg:col-span-3",
              mobilePane !== "studio" && "hidden lg:block"
            )}
          >
            <NotebookStudioPane
              activeSourcesCount={activeContextSources.length}
              audioScriptText={audioScriptText}
              isOnline={isOnline}
              busyAction={studioBusy}
              decks={notebookDecks}
              flashcards={notebookFlashcards}
              tasks={notebookTasks}
              artifacts={notebookArtifacts}
              onGenerateFlashcards={() =>
                void handleGenerateFlashcardsFromSources()
              }
              onOpenFlashcardsArena={() =>
                setActiveModal({ kind: "flashcards" })
              }
              onOpenQuizArena={() => setActiveModal({ kind: "flashcards" })}
              onGenerateStudyPlan={() =>
                void handleGenerateStudyPlanFromSources()
              }
              onOpenAgendaBoard={() => setActiveModal({ kind: "agenda" })}
              onToggleQuickTask={(task) => {
                const nextStatus = task.status === "done" ? "todo" : "done";
                onUpdateTask({
                  ...task,
                  status: nextStatus,
                  isCompleted: nextStatus === "done",
                  completedAt:
                    nextStatus === "done" ? new Date().toISOString() : null,
                  updatedAt: new Date().toISOString(),
                });
              }}
              onGenerateCornellGuide={() => void handleGenerateCornellGuide()}
              onGenerateMindMap={() => void handleGenerateMindMap()}
              onOpenMindMapArtifact={(artifact) =>
                setActiveModal({ kind: "mind_map", artifact })
              }
              onDeleteArtifact={onDeleteArtifact}
              onCollapse={() => setRightCollapsed(true)}
            />
          </div>
        ) : null}
      </div>

      {/* MODAL AMPLIO: ARENA DE FLASHCARDS SM-2 Y MODO QUIZ */}
      <Dialog
        open={activeModal?.kind === "flashcards"}
        onOpenChange={(open) => !open && setActiveModal(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto rounded-[26px] p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              Flashcards SM-2 y Examen Quiz · {notebookLabel}
            </DialogTitle>
          </DialogHeader>
          <StudyFlashcardsTab
            studentName={studentName}
            decks={notebookDecks}
            flashcards={notebookFlashcards}
            subjects={subjects}
            selectedSubjectId={null}
            isOnline={isOnline}
            aiQuotaRemaining={aiQuotaRemaining}
            aiQuotaLimit={aiQuotaLimit}
            onCreateDeck={(input) =>
              onCreateDeck({
                ...input,
                curriculumSubjectId: input.curriculumSubjectId ?? activeSubjectId,
                notebookId: activeNotebookId,
              })
            }
            onDeleteDeck={onDeleteDeck}
            onCreateCard={onCreateCard}
            onBatchAddCards={onBatchAddCards}
            onReviewCard={onReviewCard}
            onDeleteCard={onDeleteCard}
            onConsumeAiQuota={onConsumeAiQuota}
          />
        </DialogContent>
      </Dialog>

      {/* MODAL AMPLIO: AGENDA INTELIGENTE (KANBAN Y LISTA) */}
      <Dialog
        open={activeModal?.kind === "agenda"}
        onOpenChange={(open) => !open && setActiveModal(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto rounded-[26px] p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              Agenda y Plan de Estudio · {notebookLabel}
            </DialogTitle>
          </DialogHeader>
          <StudyAgendaTab
            tasks={notebookTasks}
            subjects={subjects}
            selectedSubjectId={null}
            upcomingEvaluations={notebookEvaluations}
            importedEvaluationIds={importedEvaluationIds}
            onCreateTask={(input) =>
              onCreateTask({
                ...input,
                curriculumSubjectId: input.curriculumSubjectId ?? activeSubjectId,
                notebookId: activeNotebookId,
              })
            }
            onUpdateTask={onUpdateTask}
            onDeleteTask={onDeleteTask}
            onImportEvaluationToAgenda={(ev) =>
              onImportEvaluationToAgenda(ev, activeNotebookId)
            }
          />
        </DialogContent>
      </Dialog>

      {/* MODAL AMPLIO: VISOR INTERACTIVO DE MAPA MENTAL */}
      <Dialog
        open={activeModal?.kind === "mind_map"}
        onOpenChange={(open) => !open && setActiveModal(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto rounded-[26px] p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {activeModal?.kind === "mind_map"
                ? activeModal.artifact.title
                : "Mapa Mental"}
            </DialogTitle>
          </DialogHeader>
          {activeModal?.kind === "mind_map" ? (
            <NotebookMindMapViewer
              mindMap={normalizeMindMapPayload(
                activeModal.artifact.payload,
                activeModal.artifact.title
              )}
              onAskNodeInChat={(nodeLabel) => {
                setActiveModal(null);
                void handleSendChatPrompt(
                  `Explícame en detalle "${nodeLabel}" basándote en mis fuentes y dame un ejemplo práctico.`
                );
              }}
              onCreateFlashcardFromNode={(front, back) => {
                const targetDeckId =
                  notebookDecks[0]?.id ??
                  onCreateDeck({
                    title: `Conceptos · ${notebookLabel}`.slice(0, 110),
                    description: "Tarjetas creadas desde Mapa Mental",
                    curriculumSubjectId: activeSubjectId,
                    notebookId: activeNotebookId,
                  });
                onCreateCard({
                  deckId: targetDeckId,
                  frontText: front,
                  backText: back,
                  hintText: notebookLabel,
                });
                toast.success("Concepto agregado como flashcard SM-2.");
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
