"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  Cloud,
  CloudOff,
  Flame,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppSegmented,
  AppViewHead,
  E_OUT,
} from "@/components/dashboard/AppPrimitives";
import { studyAmbientAudio } from "@/features/estudio/ambient-audio";
import { computeStudyZoneMetrics } from "@/features/estudio/metrics";
import { computeSm2Review, type Sm2Rating } from "@/features/estudio/sm2";
import { syncStudyMutationAction } from "@/features/estudio/study-actions";
import {
  enqueueOfflineMutation,
  flushPendingOfflineMutations,
  listQueuedOfflineMutations,
} from "@/lib/offline/mutation-queue";
import {
  loadStudyZoneSnapshot,
  saveStudyZoneSnapshot,
} from "@/lib/offline/study-store";
import type {
  StudyAmbientSound,
  StudyArtifactItem,
  StudyFlashcardDeckItem,
  StudyFlashcardItem,
  StudyMindMapPayload,
  StudyMutationInput,
  StudyNotebookChatMessage,
  StudyNotebookIcon,
  StudyNotebookItem,
  StudyNoteItem,
  StudyNoteSourceKind,
  StudyNoteSourceMeta,
  StudySessionItem,
  StudyTaskItem,
  StudyTaskPriority,
  StudyUpcomingEvaluationOption,
  StudyZoneWorkspaceData,
} from "@/lib/validators/study-zone";
import { StudyFocusFullscreenOverlay } from "./StudyFocusFullscreenOverlay";
import { StudyFocusOverviewTab } from "./StudyFocusOverviewTab";
import { StudyNotebookStudioView } from "./StudyNotebookStudioView";

type StudyMainViewKey = "enfoque" | "cuaderno";

function formatMiniClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function StudentStudyZoneView({
  userId,
  initialData,
}: {
  userId: string;
  initialData: StudyZoneWorkspaceData;
}) {
  const [activeTab, setActiveTab] =
    React.useState<StudyMainViewKey>("cuaderno");

  // Estado local optimista (0 ms + sincronización con Neon)
  const [notebooks, setNotebooks] = React.useState<StudyNotebookItem[]>(
    initialData.notebooks ?? []
  );
  const [tasks, setTasks] = React.useState<StudyTaskItem[]>(initialData.tasks);
  const [decks, setDecks] = React.useState<StudyFlashcardDeckItem[]>(
    initialData.decks
  );
  const [flashcards, setFlashcards] = React.useState<StudyFlashcardItem[]>(
    initialData.flashcards
  );
  const [sessions, setSessions] = React.useState<StudySessionItem[]>(
    initialData.sessions
  );
  const [notes, setNotes] = React.useState<StudyNoteItem[]>(initialData.notes);
  const [artifacts, setArtifacts] = React.useState<StudyArtifactItem[]>(
    initialData.artifacts ?? []
  );
  const [chatByNotebook, setChatByNotebook] = React.useState<
    Record<string, StudyNotebookChatMessage[]>
  >({});
  const [weeklyGoalMinutes, setWeeklyGoalMinutes] = React.useState<number>(210);
  const [aiQuotaRemaining, setAiQuotaRemaining] = React.useState<number>(
    initialData.aiQuotaRemainingToday
  );

  // Estado Offline / Sync
  const [isOnline, setIsOnline] = React.useState<boolean>(true);
  const [pendingSyncCount, setPendingSyncCount] = React.useState<number>(0);
  const [syncingNow, setSyncingNow] = React.useState<boolean>(false);

  // Estado Pomodoro + Audio persistente entre vistas
  const [phase, setPhase] = React.useState<"focus" | "break">("focus");
  const [focusMinutes, setFocusMinutes] = React.useState<number>(25);
  const [breakMinutes, setBreakMinutes] = React.useState<number>(5);
  const [secondsLeft, setSecondsLeft] = React.useState<number>(25 * 60);
  const [isRunning, setIsRunning] = React.useState<boolean>(false);
  const [sessionStartedAtIso, setSessionStartedAtIso] = React.useState<
    string | null
  >(null);
  const [pomodoroSubjectId, setPomodoroSubjectId] = React.useState<
    string | null
  >(null);
  const [focusGoal, setFocusGoal] = React.useState<string>("");
  const [ambientSound, setAmbientSound] =
    React.useState<StudyAmbientSound>("none");
  const [volume, setVolume] = React.useState<number>(0.35);
  const [fullscreenOpen, setFullscreenOpen] = React.useState<boolean>(false);

  const hydratedRef = React.useRef(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    (async () => {
      const [localSnap, queued] = await Promise.all([
        loadStudyZoneSnapshot(userId),
        listQueuedOfflineMutations().catch(() => []),
      ]);
      if (cancelled) return;
      setIsOnline(window.navigator.onLine);

      const userStudyQueue = queued.filter(
        (m) =>
          m.kind === "study_mutation" && (!m.userId || m.userId === userId)
      );
      setPendingSyncCount(userStudyQueue.length);

      if (localSnap) {
        if (localSnap.weeklyGoalMinutes >= 30) {
          setWeeklyGoalMinutes(localSnap.weeklyGoalMinutes);
        }
        if (localSnap.chatByNotebook) {
          setChatByNotebook(localSnap.chatByNotebook);
        }
        if (userStudyQueue.length > 0 || !window.navigator.onLine) {
          if (localSnap.notebooks) setNotebooks(localSnap.notebooks);
          setTasks(localSnap.tasks);
          setDecks(localSnap.decks);
          setFlashcards(localSnap.flashcards);
          setSessions(localSnap.sessions);
          setNotes(localSnap.notes);
          if (localSnap.artifacts) setArtifacts(localSnap.artifacts);
        }
      }
      hydratedRef.current = true;
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  React.useEffect(() => {
    if (!hydratedRef.current) return;
    void saveStudyZoneSnapshot({
      userId,
      savedAt: new Date().toISOString(),
      weeklyGoalMinutes,
      notebooks,
      tasks,
      decks,
      flashcards,
      sessions,
      notes,
      artifacts,
      chatByNotebook,
    });
  }, [
    userId,
    weeklyGoalMinutes,
    notebooks,
    tasks,
    decks,
    flashcards,
    sessions,
    notes,
    artifacts,
    chatByNotebook,
  ]);

  const handleManualFlush = React.useCallback(async () => {
    if (typeof window === "undefined" || !window.navigator.onLine) {
      toast.info("Sigues sin conexión. Tus cambios permanecen seguros aquí.");
      return;
    }
    setSyncingNow(true);
    try {
      const { syncedCount } = await flushPendingOfflineMutations(userId);
      const remaining = (
        await listQueuedOfflineMutations().catch(() => [])
      ).filter(
        (m) =>
          m.kind === "study_mutation" && (!m.userId || m.userId === userId)
      ).length;
      setPendingSyncCount(remaining);
      if (syncedCount > 0) {
        toast.success(
          `${syncedCount} ${syncedCount === 1 ? "cambio sincronizado" : "cambios sincronizados"} con tu cuenta.`
        );
      }
    } finally {
      setSyncingNow(false);
    }
  }, [userId]);

  React.useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void handleManualFlush();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [handleManualFlush]);

  const dispatchMutation = React.useCallback(
    async (mutation: StudyMutationInput, dedupKey: string) => {
      if (typeof window !== "undefined" && !window.navigator.onLine) {
        await enqueueOfflineMutation({
          dedupKey,
          userId,
          kind: "study_mutation",
          payload: mutation,
          clientMutationId: mutation.clientMutationId,
        }).catch(() => {});
        const queued = await listQueuedOfflineMutations().catch(() => []);
        setPendingSyncCount(
          queued.filter(
            (m) =>
              m.kind === "study_mutation" && (!m.userId || m.userId === userId)
          ).length
        );
        return;
      }

      const res = await syncStudyMutationAction(mutation);
      if (!res.ok) {
        if (res.retryable) {
          await enqueueOfflineMutation({
            dedupKey,
            userId,
            kind: "study_mutation",
            payload: mutation,
            clientMutationId: mutation.clientMutationId,
          }).catch(() => {});
          const queued = await listQueuedOfflineMutations().catch(() => []);
          setPendingSyncCount(
            queued.filter(
              (m) =>
                m.kind === "study_mutation" &&
                (!m.userId || m.userId === userId)
            ).length
          );
        } else {
          toast.error(res.message);
        }
      }
    },
    [userId]
  );

  // Audio ambiental Pomodoro
  React.useEffect(() => {
    if (isRunning && ambientSound !== "none") {
      studyAmbientAudio.start(ambientSound, volume);
    } else if (!isRunning) {
      studyAmbientAudio.stop();
    }
  }, [isRunning, ambientSound, volume]);

  React.useEffect(() => {
    return () => {
      studyAmbientAudio.stop();
    };
  }, []);

  const handleSelectAmbient = React.useCallback(
    (sound: StudyAmbientSound) => {
      setAmbientSound(sound);
      if (sound === "none") studyAmbientAudio.stop();
      else studyAmbientAudio.start(sound, volume);
    },
    [volume]
  );

  const handleChangeVolume = React.useCallback((vol: number) => {
    setVolume(vol);
    studyAmbientAudio.setVolume(vol);
  }, []);

  const totalSeconds = (phase === "focus" ? focusMinutes : breakMinutes) * 60;

  const recordCompletedFocusSession = React.useCallback(
    (elapsedMinutes: number) => {
      const clampedMins = Math.min(180, Math.max(1, Math.round(elapsedMinutes)));
      const nowIso = new Date().toISOString();
      const startedAt =
        sessionStartedAtIso ??
        new Date(Date.now() - clampedMins * 60_000).toISOString();
      const sessionId = crypto.randomUUID();
      const newSession: StudySessionItem = {
        id: sessionId,
        curriculumSubjectId: pomodoroSubjectId,
        mode: clampedMins >= 45 ? "deep_focus" : "pomodoro",
        durationMinutes: clampedMins,
        focusGoal: focusGoal.trim(),
        ambientSound,
        startedAt,
        completedAt: nowIso,
      };
      setSessions((prev) => [newSession, ...prev]);
      void dispatchMutation(
        {
          operation: "log_study_session",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: sessionId,
            curriculumSubjectId: newSession.curriculumSubjectId,
            mode: newSession.mode,
            durationMinutes: newSession.durationMinutes,
            focusGoal: newSession.focusGoal,
            ambientSound: newSession.ambientSound,
            startedAt: newSession.startedAt,
            completedAt: newSession.completedAt,
          },
        },
        `study_session:${sessionId}`
      );
      toast.success(`¡Sesión de ${clampedMins} min registrada en tu racha!`);
    },
    [
      sessionStartedAtIso,
      pomodoroSubjectId,
      focusGoal,
      ambientSound,
      dispatchMutation,
    ]
  );

  React.useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          studyAmbientAudio.playCompletionBell();
          setIsRunning(false);
          if (phase === "focus") {
            recordCompletedFocusSession(focusMinutes);
            setPhase("break");
            setSessionStartedAtIso(null);
            return breakMinutes * 60;
          }
          toast.info("Descanso completado. ¡Listo para otro bloque!");
          setPhase("focus");
          setSessionStartedAtIso(null);
          return focusMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    isRunning,
    phase,
    focusMinutes,
    breakMinutes,
    recordCompletedFocusSession,
  ]);

  const handleToggleRun = React.useCallback(() => {
    setIsRunning((running) => {
      if (!running && !sessionStartedAtIso) {
        setSessionStartedAtIso(new Date().toISOString());
      }
      return !running;
    });
  }, [sessionStartedAtIso]);

  const handleResetTimer = React.useCallback(() => {
    setIsRunning(false);
    setSessionStartedAtIso(null);
    setSecondsLeft((phase === "focus" ? focusMinutes : breakMinutes) * 60);
  }, [phase, focusMinutes, breakMinutes]);

  const handleCompleteNow = React.useCallback(() => {
    if (phase !== "focus") return;
    const mins = Math.max(1, Math.round((totalSeconds - secondsLeft) / 60));
    setIsRunning(false);
    studyAmbientAudio.playCompletionBell();
    recordCompletedFocusSession(mins);
    setSessionStartedAtIso(null);
    setSecondsLeft(focusMinutes * 60);
  }, [
    phase,
    totalSeconds,
    secondsLeft,
    focusMinutes,
    recordCompletedFocusSession,
  ]);

  const handleSelectPreset = React.useCallback(
    (nextFocus: number, nextBreak: number) => {
      setIsRunning(false);
      setSessionStartedAtIso(null);
      setFocusMinutes(nextFocus);
      setBreakMinutes(nextBreak);
      setPhase("focus");
      setSecondsLeft(nextFocus * 60);
    },
    []
  );

  const handleSwitchPhase = React.useCallback(
    (nextPhase: "focus" | "break") => {
      setIsRunning(false);
      setSessionStartedAtIso(null);
      setPhase(nextPhase);
      setSecondsLeft(
        (nextPhase === "focus" ? focusMinutes : breakMinutes) * 60
      );
    },
    [focusMinutes, breakMinutes]
  );

  // Handlers de Cuadernos Dinámicos
  const handleCreateNotebook = React.useCallback(
    (input: {
      title: string;
      icon: StudyNotebookIcon;
      curriculumSubjectId: string | null;
    }) => {
      const nowIso = new Date().toISOString();
      const created: StudyNotebookItem = {
        id: crypto.randomUUID(),
        title: input.title,
        icon: input.icon,
        curriculumSubjectId: input.curriculumSubjectId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotebooks((prev) => [created, ...prev]);
      void dispatchMutation(
        {
          operation: "upsert_notebook",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: created.id,
            title: created.title,
            icon: created.icon,
            curriculumSubjectId: created.curriculumSubjectId,
          },
        },
        `study_notebook:${created.id}`
      );
      toast.success(`Cuaderno «${created.title}» creado.`);
      return created;
    },
    [dispatchMutation]
  );

  const handleUpdateNotebook = React.useCallback(
    (updated: StudyNotebookItem) => {
      setNotebooks((prev) =>
        prev.map((nb) => (nb.id === updated.id ? updated : nb))
      );
      void dispatchMutation(
        {
          operation: "upsert_notebook",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: updated.id,
            title: updated.title,
            icon: updated.icon,
            curriculumSubjectId: updated.curriculumSubjectId,
          },
        },
        `study_notebook:${updated.id}`
      );
      toast.success("Cuaderno actualizado.");
    },
    [dispatchMutation]
  );

  const handleDeleteNotebook = React.useCallback(
    (notebookId: string) => {
      setNotebooks((prev) => prev.filter((nb) => nb.id !== notebookId));
      setNotes((prev) =>
        prev.map((n) =>
          n.notebookId === notebookId ? { ...n, notebookId: null } : n
        )
      );
      setDecks((prev) =>
        prev.map((d) =>
          d.notebookId === notebookId ? { ...d, notebookId: null } : d
        )
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.notebookId === notebookId ? { ...t, notebookId: null } : t
        )
      );
      setArtifacts((prev) =>
        prev.map((a) =>
          a.notebookId === notebookId ? { ...a, notebookId: null } : a
        )
      );
      void dispatchMutation(
        {
          operation: "delete_notebook",
          clientMutationId: crypto.randomUUID(),
          payload: { id: notebookId },
        },
        `study_notebook_del:${notebookId}`
      );
      toast.success(
        "Cuaderno eliminado. Sus fuentes y tarjetas se conservaron en el Cuaderno General."
      );
    },
    [dispatchMutation]
  );

  // Handlers de Tareas
  const handleCreateTask = React.useCallback(
    (input: {
      title: string;
      curriculumSubjectId: string | null;
      notebookId?: string | null;
      dueDate: string | null;
      priority: StudyTaskPriority;
      notes: string;
      sourceEvaluationItemId?: string | null;
    }) => {
      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const task: StudyTaskItem = {
        id,
        curriculumSubjectId: input.curriculumSubjectId,
        notebookId: input.notebookId ?? null,
        sourceEvaluationItemId: input.sourceEvaluationItemId ?? null,
        title: input.title,
        notes: input.notes,
        dueDate: input.dueDate,
        priority: input.priority,
        status: "todo",
        subtasks: [],
        isCompleted: false,
        completedAt: null,
        updatedAt: nowIso,
      };
      setTasks((prev) => [task, ...prev]);
      void dispatchMutation(
        {
          operation: "upsert_task",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: task.id,
            curriculumSubjectId: task.curriculumSubjectId,
            notebookId: task.notebookId,
            sourceEvaluationItemId: task.sourceEvaluationItemId,
            title: task.title,
            notes: task.notes,
            dueDate: task.dueDate,
            priority: task.priority,
            status: task.status,
            subtasks: task.subtasks,
          },
        },
        `study_task:${task.id}`
      );
      toast.success("Tarea agregada a tu agenda.");
    },
    [dispatchMutation]
  );

  const handleBatchCreateTasks = React.useCallback(
    (
      batchInput: Array<{
        curriculumSubjectId: string | null;
        notebookId?: string | null;
        title: string;
        notes: string;
        dueDate: string | null;
        priority: StudyTaskPriority;
        subtasks: string[];
      }>
    ) => {
      const nowIso = new Date().toISOString();
      const created: StudyTaskItem[] = batchInput.map((item) => ({
        id: crypto.randomUUID(),
        curriculumSubjectId: item.curriculumSubjectId,
        notebookId: item.notebookId ?? null,
        sourceEvaluationItemId: null,
        title: item.title,
        notes: item.notes,
        dueDate: item.dueDate,
        priority: item.priority,
        status: "todo",
        subtasks: item.subtasks.map((s) => ({
          id: crypto.randomUUID(),
          title: s,
          done: false,
        })),
        isCompleted: false,
        completedAt: null,
        updatedAt: nowIso,
      }));
      setTasks((prev) => [...created, ...prev]);
      void dispatchMutation(
        {
          operation: "batch_create_tasks",
          clientMutationId: crypto.randomUUID(),
          payload: {
            notebookId: created[0]?.notebookId ?? null,
            tasks: created.map((t) => ({
              id: t.id,
              curriculumSubjectId: t.curriculumSubjectId,
              notebookId: t.notebookId,
              title: t.title,
              notes: t.notes,
              dueDate: t.dueDate,
              priority: t.priority,
              subtasks: t.subtasks,
            })),
          },
        },
        `study_tasks_batch:${Date.now()}`
      );
    },
    [dispatchMutation]
  );

  const handleUpdateTask = React.useCallback(
    (updated: StudyTaskItem) => {
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      void dispatchMutation(
        {
          operation: "upsert_task",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: updated.id,
            curriculumSubjectId: updated.curriculumSubjectId,
            notebookId: updated.notebookId,
            sourceEvaluationItemId: updated.sourceEvaluationItemId,
            title: updated.title,
            notes: updated.notes,
            dueDate: updated.dueDate,
            priority: updated.priority,
            status: updated.status,
            subtasks: updated.subtasks,
          },
        },
        `study_task:${updated.id}`
      );
    },
    [dispatchMutation]
  );

  const handleDeleteTask = React.useCallback(
    (taskId: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      void dispatchMutation(
        {
          operation: "delete_task",
          clientMutationId: crypto.randomUUID(),
          payload: { id: taskId },
        },
        `study_task_del:${taskId}`
      );
      toast.success("Tarea eliminada.");
    },
    [dispatchMutation]
  );

  const handleImportEvaluation = React.useCallback(
    (ev: StudyUpcomingEvaluationOption, notebookId?: string | null) => {
      handleCreateTask({
        title: `Preparar ${ev.typeLabel}: ${ev.title}`,
        curriculumSubjectId: ev.curriculumSubjectId,
        notebookId: notebookId ?? null,
        sourceEvaluationItemId: ev.id,
        dueDate: ev.scheduledDate,
        priority: ev.weightPercent >= 25 ? "high" : "medium",
        notes: `${ev.subjectName}${ev.weightPercent > 0 ? ` · Ponderación ${ev.weightPercent}%` : ""}`,
      });
    },
    [handleCreateTask]
  );

  // Handlers de Mazos y Flashcards
  const handleCreateDeck = React.useCallback(
    (input: {
      title: string;
      description: string;
      curriculumSubjectId: string | null;
      notebookId?: string | null;
    }) => {
      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const deck: StudyFlashcardDeckItem = {
        id,
        curriculumSubjectId: input.curriculumSubjectId,
        notebookId: input.notebookId ?? null,
        title: input.title,
        description: input.description,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setDecks((prev) => [deck, ...prev]);
      void dispatchMutation(
        {
          operation: "upsert_deck",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: deck.id,
            curriculumSubjectId: deck.curriculumSubjectId,
            notebookId: deck.notebookId,
            title: deck.title,
            description: deck.description,
          },
        },
        `study_deck:${deck.id}`
      );
      return id;
    },
    [dispatchMutation]
  );

  const handleDeleteDeck = React.useCallback(
    (deckId: string) => {
      setDecks((prev) => prev.filter((d) => d.id !== deckId));
      setFlashcards((prev) => prev.filter((c) => c.deckId !== deckId));
      void dispatchMutation(
        {
          operation: "delete_deck",
          clientMutationId: crypto.randomUUID(),
          payload: { id: deckId },
        },
        `study_deck_del:${deckId}`
      );
      toast.success("Mazo eliminado.");
    },
    [dispatchMutation]
  );

  const handleCreateCard = React.useCallback(
    (input: {
      deckId: string;
      frontText: string;
      backText: string;
      hintText: string;
    }) => {
      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const card: StudyFlashcardItem = {
        id,
        deckId: input.deckId,
        frontText: input.frontText,
        backText: input.backText,
        hintText: input.hintText,
        masteryLevel: 0,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        nextReviewAt: nowIso,
        lastReviewedAt: null,
        updatedAt: nowIso,
      };
      setFlashcards((prev) => [...prev, card]);
      void dispatchMutation(
        {
          operation: "upsert_flashcard",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: card.id,
            deckId: card.deckId,
            frontText: card.frontText,
            backText: card.backText,
            hintText: card.hintText,
          },
        },
        `study_card:${card.id}`
      );
    },
    [dispatchMutation]
  );

  const handleBatchAddCards = React.useCallback(
    (
      deckId: string,
      cardsInput: Array<{
        frontText: string;
        backText: string;
        hintText: string;
      }>
    ) => {
      const nowIso = new Date().toISOString();
      const created: StudyFlashcardItem[] = cardsInput.map((c) => ({
        id: crypto.randomUUID(),
        deckId,
        frontText: c.frontText,
        backText: c.backText,
        hintText: c.hintText ?? "",
        masteryLevel: 0,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        nextReviewAt: nowIso,
        lastReviewedAt: null,
        updatedAt: nowIso,
      }));
      setFlashcards((prev) => [...prev, ...created]);
      void dispatchMutation(
        {
          operation: "batch_create_flashcards",
          clientMutationId: crypto.randomUUID(),
          payload: {
            deckId,
            cards: created.map((c) => ({
              id: c.id,
              frontText: c.frontText,
              backText: c.backText,
              hintText: c.hintText,
            })),
          },
        },
        `study_cards_batch:${deckId}:${Date.now()}`
      );
    },
    [dispatchMutation]
  );

  const handleReviewCard = React.useCallback(
    (card: StudyFlashcardItem, rating: Sm2Rating) => {
      const outcome = computeSm2Review(card, rating);
      const nowIso = new Date().toISOString();
      const updated: StudyFlashcardItem = {
        ...card,
        masteryLevel: outcome.masteryLevel,
        easeFactor: outcome.easeFactor,
        intervalDays: outcome.intervalDays,
        repetitions: outcome.repetitions,
        nextReviewAt: outcome.nextReviewAt,
        lastReviewedAt: nowIso,
        updatedAt: nowIso,
      };
      setFlashcards((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      void dispatchMutation(
        {
          operation: "review_flashcard",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: updated.id,
            masteryLevel: updated.masteryLevel,
            easeFactor: updated.easeFactor,
            intervalDays: updated.intervalDays,
            repetitions: updated.repetitions,
            nextReviewAt: updated.nextReviewAt,
          },
        },
        `study_card_review:${updated.id}`
      );
    },
    [dispatchMutation]
  );

  const handleDeleteCard = React.useCallback(
    (cardId: string) => {
      setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
      void dispatchMutation(
        {
          operation: "delete_flashcard",
          clientMutationId: crypto.randomUUID(),
          payload: { id: cardId },
        },
        `study_card_del:${cardId}`
      );
    },
    [dispatchMutation]
  );

  // Handlers de Fuentes / Apuntes
  const handleCreateSource = React.useCallback(
    (input: {
      title: string;
      notesBody: string;
      curriculumSubjectId: string | null;
      notebookId?: string | null;
      sourceKind: StudyNoteSourceKind;
      sourceMeta?: StudyNoteSourceMeta;
      cuesText?: string;
      summaryText?: string;
    }) => {
      const nowIso = new Date().toISOString();
      const created: StudyNoteItem = {
        id: crypto.randomUUID(),
        curriculumSubjectId: input.curriculumSubjectId,
        notebookId: input.notebookId ?? null,
        title: input.title,
        cuesText: input.cuesText ?? "",
        notesBody: input.notesBody,
        summaryText: input.summaryText ?? "",
        isPinned: false,
        sourceKind: input.sourceKind,
        sourceMeta: input.sourceMeta ?? {},
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotes((prev) => [created, ...prev]);
      if (created.notebookId) {
        setNotebooks((prev) =>
          prev.map((nb) =>
            nb.id === created.notebookId ? { ...nb, updatedAt: nowIso } : nb
          )
        );
      }
      void dispatchMutation(
        {
          operation: "upsert_note",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: created.id,
            curriculumSubjectId: created.curriculumSubjectId,
            notebookId: created.notebookId,
            title: created.title,
            cuesText: created.cuesText,
            notesBody: created.notesBody,
            summaryText: created.summaryText,
            isPinned: created.isPinned,
            sourceKind: created.sourceKind,
            sourceMeta: created.sourceMeta,
          },
        },
        `study_note:${created.id}`
      );
      return created;
    },
    [dispatchMutation]
  );

  const handleSaveSource = React.useCallback(
    (note: StudyNoteItem) => {
      setNotes((prev) =>
        prev
          .map((n) => (n.id === note.id ? note : n))
          .sort(
            (a, b) =>
              Number(b.isPinned) - Number(a.isPinned) ||
              b.updatedAt.localeCompare(a.updatedAt)
          )
      );
      void dispatchMutation(
        {
          operation: "upsert_note",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: note.id,
            curriculumSubjectId: note.curriculumSubjectId,
            notebookId: note.notebookId,
            title: note.title,
            cuesText: note.cuesText,
            notesBody: note.notesBody,
            summaryText: note.summaryText,
            isPinned: note.isPinned,
            sourceKind: note.sourceKind,
            sourceMeta: note.sourceMeta,
          },
        },
        `study_note:${note.id}`
      );
    },
    [dispatchMutation]
  );

  const handleDeleteSource = React.useCallback(
    (noteId: string) => {
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      void dispatchMutation(
        {
          operation: "delete_note",
          clientMutationId: crypto.randomUUID(),
          payload: { id: noteId },
        },
        `study_note_del:${noteId}`
      );
      toast.success("Fuente eliminada.");
    },
    [dispatchMutation]
  );

  // Handlers de Artefactos del Studio (Mapas Mentales)
  const handleSaveArtifact = React.useCallback(
    (input: {
      curriculumSubjectId: string | null;
      notebookId?: string | null;
      artifactType: "mind_map" | "study_guide";
      title: string;
      payload: StudyMindMapPayload;
      sourceIds: string[];
    }) => {
      const nowIso = new Date().toISOString();
      const created: StudyArtifactItem = {
        id: crypto.randomUUID(),
        curriculumSubjectId: input.curriculumSubjectId,
        notebookId: input.notebookId ?? null,
        artifactType: input.artifactType,
        title: input.title,
        payload: input.payload,
        sourceIds: input.sourceIds,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setArtifacts((prev) => [created, ...prev]);
      void dispatchMutation(
        {
          operation: "upsert_artifact",
          clientMutationId: crypto.randomUUID(),
          payload: {
            id: created.id,
            curriculumSubjectId: created.curriculumSubjectId,
            notebookId: created.notebookId,
            artifactType: created.artifactType,
            title: created.title,
            payload: created.payload as unknown as Record<string, unknown>,
            sourceIds: created.sourceIds,
          },
        },
        `study_artifact:${created.id}`
      );
      return created;
    },
    [dispatchMutation]
  );

  const handleDeleteArtifact = React.useCallback(
    (artifactId: string) => {
      setArtifacts((prev) => prev.filter((a) => a.id !== artifactId));
      void dispatchMutation(
        {
          operation: "delete_artifact",
          clientMutationId: crypto.randomUUID(),
          payload: { id: artifactId },
        },
        `study_artifact_del:${artifactId}`
      );
      toast.success("Mapa mental eliminado.");
    },
    [dispatchMutation]
  );

  const handleUpdateChatHistory = React.useCallback(
    (notebookKey: string, messages: StudyNotebookChatMessage[]) => {
      setChatByNotebook((prev) => ({
        ...prev,
        [notebookKey]: messages.slice(-40),
      }));
    },
    []
  );

  const metrics = React.useMemo(
    () =>
      computeStudyZoneMetrics({
        sessions,
        tasks,
        flashcards,
        subjects: initialData.subjects,
        todayIso: initialData.todayIso,
      }),
    [sessions, tasks, flashcards, initialData.subjects, initialData.todayIso]
  );

  const importedEvaluationIds = React.useMemo(
    () =>
      new Set(
        tasks
          .map((t) => t.sourceEvaluationItemId)
          .filter((id): id is string => Boolean(id))
      ),
    [tasks]
  );

  const pomodoroSubjectLabel = React.useMemo(() => {
    if (!pomodoroSubjectId) return "Estudio general";
    return (
      initialData.subjects.find(
        (s) => s.curriculumSubjectId === pomodoroSubjectId
      )?.subjectName ?? "Estudio general"
    );
  }, [pomodoroSubjectId, initialData.subjects]);

  return (
    <div className="flex flex-col gap-5 pb-12">
      {/* Cabecera editorial limpia con 2 vistas: Cuaderno Studio + Enfoque y Pulso */}
      <AppViewHead
        id="siga-h-study-zone"
        title="Zona de Estudio"
        sub="Tu cuaderno interactivo con fuentes, chat con citas, flashcards SM-2, mapas mentales y enfoque Pomodoro disponible sin conexión."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                !isOnline
                  ? "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                  : pendingSyncCount > 0
                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                    : "bg-card text-foreground shadow-[var(--fy-shadow)]"
              )}
            >
              {isOnline ? (
                <Cloud
                  className="size-3.5 text-[var(--fy-mark)]"
                  aria-hidden="true"
                />
              ) : (
                <CloudOff className="size-3.5" aria-hidden="true" />
              )}
              <span>
                {!isOnline
                  ? "Modo sin conexión · Guardado local"
                  : pendingSyncCount > 0
                    ? `${pendingSyncCount} por sincronizar`
                    : "Sincronizado"}
              </span>
            </span>

            {pendingSyncCount > 0 && isOnline ? (
              <button
                type="button"
                onClick={() => void handleManualFlush()}
                disabled={syncingNow}
                className="siga-focus inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] hover:opacity-85"
              >
                <RefreshCw
                  className={cn("size-3.5", syncingNow && "animate-spin")}
                  aria-hidden="true"
                />
                <span>Sincronizar</span>
              </button>
            ) : null}
          </div>
        }
      >
        <AppSegmented<StudyMainViewKey>
          id="siga-study-tabs"
          label="Vistas de la Zona de Estudio"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              id: "cuaderno",
              label: "Cuaderno Studio",
              icon: BookOpen,
              count:
                metrics.dueFlashcardsCount + metrics.pendingTasksCount ||
                undefined,
            },
            {
              id: "enfoque",
              label: "Enfoque y Pulso",
              icon: Flame,
              count: metrics.currentStreakDays || undefined,
            },
          ]}
        />
      </AppViewHead>

      {/* VISTA 1: CUADERNO STUDIO (GALERÍA DINÁMICA + 3 PANELES ESTILO GOOGLE NOTEBOOKLM) */}
      {activeTab === "cuaderno" ? (
        <StudyNotebookStudioView
          studentName={initialData.studentName}
          subjects={initialData.subjects}
          upcomingEvaluations={initialData.upcomingEvaluations}
          importedEvaluationIds={importedEvaluationIds}
          notebooks={notebooks}
          tasks={tasks}
          decks={decks}
          flashcards={flashcards}
          notes={notes}
          artifacts={artifacts}
          chatByNotebook={chatByNotebook}
          isOnline={isOnline}
          aiQuotaRemaining={aiQuotaRemaining}
          aiQuotaLimit={initialData.aiQuotaLimitPerDay}
          onCreateNotebook={handleCreateNotebook}
          onUpdateNotebook={handleUpdateNotebook}
          onDeleteNotebook={handleDeleteNotebook}
          onUpdateChatHistory={handleUpdateChatHistory}
          onConsumeAiQuota={setAiQuotaRemaining}
          onCreateTask={handleCreateTask}
          onBatchCreateTasks={handleBatchCreateTasks}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
          onImportEvaluationToAgenda={handleImportEvaluation}
          onCreateDeck={handleCreateDeck}
          onDeleteDeck={handleDeleteDeck}
          onCreateCard={handleCreateCard}
          onBatchAddCards={handleBatchAddCards}
          onReviewCard={handleReviewCard}
          onDeleteCard={handleDeleteCard}
          onCreateSource={handleCreateSource}
          onSaveSource={handleSaveSource}
          onDeleteSource={handleDeleteSource}
          onSaveArtifact={handleSaveArtifact}
          onDeleteArtifact={handleDeleteArtifact}
        />
      ) : null}

      {/* VISTA 2: ENFOQUE Y PULSO (POMODORO + SONIDOS WEB AUDIO + HEATMAP) */}
      {activeTab === "enfoque" ? (
        <StudyFocusOverviewTab
          metrics={metrics}
          weeklyGoalMinutes={weeklyGoalMinutes}
          onChangeWeeklyGoal={setWeeklyGoalMinutes}
          subjects={initialData.subjects}
          upcomingEvaluations={initialData.upcomingEvaluations}
          importedEvaluationIds={importedEvaluationIds}
          onImportEvaluationToAgenda={handleImportEvaluation}
          onJumpToTab={() => setActiveTab("cuaderno")}
          phase={phase}
          focusMinutes={focusMinutes}
          breakMinutes={breakMinutes}
          secondsLeft={secondsLeft}
          totalSeconds={totalSeconds}
          isRunning={isRunning}
          pomodoroSubjectId={pomodoroSubjectId}
          focusGoal={focusGoal}
          ambientSound={ambientSound}
          volume={volume}
          onSelectPreset={handleSelectPreset}
          onSwitchPhase={handleSwitchPhase}
          onToggleRun={handleToggleRun}
          onReset={handleResetTimer}
          onCompleteNow={handleCompleteNow}
          onChangePomodoroSubject={setPomodoroSubjectId}
          onChangeFocusGoal={setFocusGoal}
          onSelectAmbient={handleSelectAmbient}
          onChangeVolume={handleChangeVolume}
          onOpenFullscreen={() => setFullscreenOpen(true)}
        />
      ) : null}

      {/* Mini-píldora flotante persistente del Pomodoro al trabajar en el Cuaderno Studio */}
      <AnimatePresence>
        {isRunning && activeTab !== "enfoque" && !fullscreenOpen ? (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.24, ease: E_OUT }}
            className="fixed right-5 bottom-24 z-40 flex items-center gap-2.5 rounded-full bg-[var(--fy-950)] px-4 py-2 text-white shadow-[var(--fy-pop)] lg:bottom-6"
          >
            <span className="size-2 rounded-full bg-emerald-400" />
            <span className="text-sm font-semibold tabular-nums">
              {formatMiniClock(secondsLeft)}
            </span>
            <span className="hidden max-w-[140px] truncate text-xs text-white/75 sm:inline">
              {pomodoroSubjectLabel}
            </span>
            <button
              type="button"
              onClick={handleToggleRun}
              aria-label={isRunning ? "Pausar reloj" : "Reanudar reloj"}
              className="siga-focus grid size-7 place-items-center rounded-full bg-white/15 hover:bg-white/25"
            >
              {isRunning ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              aria-label="Abrir modo inmersivo"
              className="siga-focus grid size-7 place-items-center rounded-full bg-white/15 hover:bg-white/25"
            >
              <Maximize2 className="size-3.5" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Modo Inmersivo Fullscreen */}
      <AnimatePresence>
        {fullscreenOpen ? (
          <StudyFocusFullscreenOverlay
            open={fullscreenOpen}
            phase={phase}
            secondsLeft={secondsLeft}
            totalSeconds={totalSeconds}
            isRunning={isRunning}
            subjectLabel={pomodoroSubjectLabel}
            focusGoal={focusGoal}
            ambientSound={ambientSound}
            volume={volume}
            onToggleRun={handleToggleRun}
            onReset={handleResetTimer}
            onCompleteNow={handleCompleteNow}
            onSelectAmbient={handleSelectAmbient}
            onChangeVolume={handleChangeVolume}
            onClose={() => setFullscreenOpen(false)}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
