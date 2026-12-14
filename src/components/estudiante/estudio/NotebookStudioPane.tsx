"use client";

import * as React from "react";
import {
  CheckCircle2,
  Circle,
  FileDown,
  GitBranch,
  Headphones,
  Layers,
  ListTodo,
  Loader2,
  PanelRightClose,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { AppCard } from "@/components/dashboard/AppPrimitives";
import { isFlashcardDue } from "@/features/estudio/sm2";
import { studySpeechOverview } from "@/features/estudio/speech-overview";
import type {
  StudyArtifactItem,
  StudyFlashcardDeckItem,
  StudyFlashcardItem,
  StudyTaskItem,
} from "@/lib/validators/study-zone";

export type StudioBusyKey =
  | "flashcards"
  | "study_plan"
  | "mind_map"
  | "cornell_guide"
  | null;

export interface NotebookStudioPaneProps {
  activeSourcesCount: number;
  audioScriptText: string;
  isOnline: boolean;
  busyAction: StudioBusyKey;
  decks: StudyFlashcardDeckItem[];
  flashcards: StudyFlashcardItem[];
  tasks: StudyTaskItem[];
  artifacts: StudyArtifactItem[];
  onGenerateFlashcards: () => void;
  onOpenFlashcardsArena: (deckId?: string) => void;
  onOpenQuizArena: () => void;
  onGenerateStudyPlan: () => void;
  onOpenAgendaBoard: () => void;
  onToggleQuickTask: (task: StudyTaskItem) => void;
  onGenerateCornellGuide: () => void;
  onGenerateMindMap: () => void;
  onOpenMindMapArtifact: (artifact: StudyArtifactItem) => void;
  onDeleteArtifact: (id: string) => void;
  onCollapse?: () => void;
}

const SPEECH_RATES = [0.85, 1, 1.25, 1.5] as const;

export function NotebookStudioPane({
  activeSourcesCount,
  audioScriptText,
  isOnline,
  busyAction,
  decks,
  flashcards,
  tasks,
  artifacts,
  onGenerateFlashcards,
  onOpenFlashcardsArena,
  onOpenQuizArena,
  onGenerateStudyPlan,
  onOpenAgendaBoard,
  onToggleQuickTask,
  onGenerateCornellGuide,
  onGenerateMindMap,
  onOpenMindMapArtifact,
  onDeleteArtifact,
  onCollapse,
}: NotebookStudioPaneProps) {
  const [audioOpen, setAudioOpen] = React.useState(false);
  const [audioState, setAudioState] = React.useState<
    "idle" | "playing" | "paused"
  >("idle");
  const [speechRate, setSpeechRate] = React.useState<number>(1);
  const [chunkIdx, setChunkIdx] = React.useState(0);
  const [chunkTotal, setChunkTotal] = React.useState(0);
  const [currentExcerpt, setCurrentExcerpt] = React.useState("");

  React.useEffect(() => {
    return () => {
      studySpeechOverview.stop();
    };
  }, []);

  const handleToggleAudioOverview = () => {
    if (!studySpeechOverview.isSupported()) {
      toast.error(
        "Tu navegador no soporta lectura de voz sin conexión."
      );
      return;
    }

    setAudioOpen(true);

    if (audioState === "playing") {
      studySpeechOverview.pause();
      return;
    }
    if (audioState === "paused") {
      studySpeechOverview.resume();
      return;
    }

    if (!audioScriptText.trim()) {
      toast.info(
        "Marca al menos una fuente con contenido a la izquierda para escuchar el resumen."
      );
      return;
    }

    const started = studySpeechOverview.start(audioScriptText, speechRate, {
      onChunkChange: (idx, total, text) => {
        setChunkIdx(idx);
        setChunkTotal(total);
        setCurrentExcerpt(text);
      },
      onStateChange: (next) => setAudioState(next),
    });

    if (!started) {
      toast.info("No hay suficiente texto en las fuentes seleccionadas.");
    }
  };

  const handleRateChange = (nextRate: number) => {
    setSpeechRate(nextRate);
    studySpeechOverview.setRate(nextRate);
  };

  const pendingTasks = tasks.filter((t) => t.status !== "done");
  const totalDueCards = flashcards.filter((c) => isFlashcardDue(c)).length;

  return (
    <AppCard className="flex h-full min-h-[540px] flex-col gap-4 p-4">
      {/* Cabecera del panel Studio */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Studio</h2>
          <p className="text-[11px] text-muted-foreground">
            Transforma tus fuentes en estudio activo
          </p>
        </div>
        {onCollapse ? (
          <button
            type="button"
            onClick={onCollapse}
            title="Contraer panel Studio"
            aria-label="Contraer panel Studio"
            className="siga-focus hidden size-8 place-items-center rounded-full bg-muted text-muted-foreground hover:text-foreground lg:grid"
          >
            <PanelRightClose className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Cuadrícula 2x3 de 6 Tarjetas Studio Pro estilo Google NotebookLM */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={
            activeSourcesCount > 0 && isOnline
              ? onGenerateFlashcards
              : () => onOpenFlashcardsArena()
          }
          className="siga-focus flex flex-col items-start gap-1.5 rounded-[16px] bg-muted p-3 text-left transition-colors hover:bg-[var(--fy-soft)] disabled:opacity-60"
        >
          <span className="grid size-8 place-items-center rounded-xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            {busyAction === "flashcards" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Layers className="size-4" />
            )}
          </span>
          <span className="text-xs font-semibold text-foreground">
            Flashcards SM-2
          </span>
          <span className="text-[10.5px] leading-tight text-muted-foreground">
            {activeSourcesCount > 0 && isOnline
              ? "Generar desde fuentes"
              : `${totalDueCards} por repasar`}
          </span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={onOpenQuizArena}
          className="siga-focus flex flex-col items-start gap-1.5 rounded-[16px] bg-muted p-3 text-left transition-colors hover:bg-[var(--fy-soft)] disabled:opacity-60"
        >
          <span className="grid size-8 place-items-center rounded-xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            <Trophy className="size-4" />
          </span>
          <span className="text-xs font-semibold text-foreground">
            Examen Quiz
          </span>
          <span className="text-[10.5px] leading-tight text-muted-foreground">
            Autoevaluación rápida
          </span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={
            activeSourcesCount > 0 && isOnline
              ? onGenerateStudyPlan
              : onOpenAgendaBoard
          }
          className="siga-focus flex flex-col items-start gap-1.5 rounded-[16px] bg-muted p-3 text-left transition-colors hover:bg-[var(--fy-soft)] disabled:opacity-60"
        >
          <span className="grid size-8 place-items-center rounded-xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            {busyAction === "study_plan" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ListTodo className="size-4" />
            )}
          </span>
          <span className="text-xs font-semibold text-foreground">
            Agenda / Plan
          </span>
          <span className="text-[10.5px] leading-tight text-muted-foreground">
            {activeSourcesCount > 0 && isOnline
              ? "Plan IA → Tareas"
              : `${pendingTasks.length} pendientes`}
          </span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={onGenerateCornellGuide}
          className="siga-focus flex flex-col items-start gap-1.5 rounded-[16px] bg-muted p-3 text-left transition-colors hover:bg-[var(--fy-soft)] disabled:opacity-60"
        >
          <span className="grid size-8 place-items-center rounded-xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            {busyAction === "cornell_guide" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileDown className="size-4" />
            )}
          </span>
          <span className="text-xs font-semibold text-foreground">
            Guía Cornell
          </span>
          <span className="text-[10.5px] leading-tight text-muted-foreground">
            Resumen y PDF
          </span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={onGenerateMindMap}
          className="siga-focus flex flex-col items-start gap-1.5 rounded-[16px] bg-muted p-3 text-left transition-colors hover:bg-[var(--fy-soft)] disabled:opacity-60"
        >
          <span className="grid size-8 place-items-center rounded-xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            {busyAction === "mind_map" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <GitBranch className="size-4" />
            )}
          </span>
          <span className="text-xs font-semibold text-foreground">
            Mapa Mental
          </span>
          <span className="text-[10.5px] leading-tight text-muted-foreground">
            {isOnline ? "Diagrama interactivo" : "Árbol desde apuntes"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleToggleAudioOverview}
          className={cn(
            "siga-focus flex flex-col items-start gap-1.5 rounded-[16px] p-3 text-left transition-colors",
            audioState !== "idle"
              ? "bg-[var(--fy-soft)] ring-1 ring-[var(--fy-700)]"
              : "bg-muted hover:bg-[var(--fy-soft)]"
          )}
        >
          <span className="grid size-8 place-items-center rounded-xl bg-card text-[var(--fy-mark)] shadow-[var(--fy-shadow)]">
            <Headphones className="size-4" />
          </span>
          <span className="text-xs font-semibold text-foreground">
            Escuchar
          </span>
          <span className="text-[10.5px] leading-tight text-muted-foreground">
            {audioState === "playing" ? "Reproduciendo..." : "Audio sin red"}
          </span>
        </button>
      </div>

      {/* Reproductor compacto "Escuchar Resumen" 100 % offline */}
      {audioOpen ? (
        <div className="rounded-[16px] bg-[var(--fy-950)] p-3.5 text-white">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
              <Headphones className="size-3.5 text-emerald-400" />
              Resumen en audio · Sin conexión
            </span>
            <span className="text-[10.5px] tabular-nums text-white/70">
              {chunkTotal > 0 ? `${chunkIdx + 1}/${chunkTotal}` : "Listo"}
            </span>
          </div>

          {currentExcerpt ? (
            <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-white/80">
              {currentExcerpt}
            </p>
          ) : null}

          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[var(--fy-400)] transition-all"
              style={{
                width: `${chunkTotal > 0 ? Math.round(((chunkIdx + 1) / chunkTotal) * 100) : 0}%`,
              }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => studySpeechOverview.skip(-1)}
                aria-label="Bloque anterior"
                className="grid size-7 place-items-center rounded-full bg-white/12 hover:bg-white/22"
              >
                <SkipBack className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToggleAudioOverview}
                aria-label={audioState === "playing" ? "Pausar" : "Reproducir"}
                className="grid size-8 place-items-center rounded-full bg-white text-[var(--fy-950)]"
              >
                {audioState === "playing" ? (
                  <Pause className="size-3.5" />
                ) : (
                  <Play className="size-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => studySpeechOverview.skip(1)}
                aria-label="Bloque siguiente"
                className="grid size-7 place-items-center rounded-full bg-white/12 hover:bg-white/22"
              >
                <SkipForward className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  studySpeechOverview.stop();
                  setAudioOpen(false);
                }}
                aria-label="Detener audio"
                className="grid size-7 place-items-center rounded-full bg-white/12 hover:bg-white/22"
              >
                <Square className="size-3" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              {SPEECH_RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleRateChange(r)}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums",
                    speechRate === r
                      ? "bg-white text-[var(--fy-950)]"
                      : "text-white/70 hover:bg-white/10"
                  )}
                >
                  {r}×
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Lista de Artefactos del Cuaderno */}
      <div className="siga-scroll flex-1 space-y-3 overflow-y-auto border-t border-border/50 pt-3 pr-0.5">
        {/* Mapas Mentales */}
        {artifacts.length > 0 ? (
          <div>
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Mapas Mentales ({artifacts.length})
            </p>
            <div className="space-y-1.5">
              {artifacts.map((art) => (
                <div
                  key={art.id}
                  className="flex items-center justify-between gap-2 rounded-[14px] bg-muted/80 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => onOpenMindMapArtifact(art)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <GitBranch className="size-3.5 shrink-0 text-[var(--fy-mark)]" />
                    <span className="truncate text-xs font-semibold text-foreground hover:underline">
                      {art.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteArtifact(art.id)}
                    aria-label="Eliminar mapa mental"
                    className="rounded-md p-1 text-muted-foreground hover:text-[var(--fy-rose)]"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Mazos de Flashcards */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Mazos de Flashcards ({decks.length})
            </p>
            <button
              type="button"
              onClick={() => onOpenFlashcardsArena()}
              className="text-[11px] font-semibold text-[var(--fy-text)] hover:underline"
            >
              Ver todos
            </button>
          </div>
          {decks.length === 0 ? (
            <p className="rounded-[12px] bg-muted/60 px-3 py-2.5 text-[11px] text-muted-foreground">
              Aún no tienes mazos en este cuaderno.
            </p>
          ) : (
            <div className="space-y-1.5">
              {decks.slice(0, 4).map((deck) => {
                const dCards = flashcards.filter((c) => c.deckId === deck.id);
                const due = dCards.filter((c) => isFlashcardDue(c)).length;
                return (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => onOpenFlashcardsArena(deck.id)}
                    className="siga-focus flex w-full items-center justify-between gap-2 rounded-[14px] bg-muted/80 px-3 py-2 text-left transition-colors hover:bg-[var(--fy-soft)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {deck.title}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground tabular-nums">
                        {dCards.length} tarjetas
                      </p>
                    </div>
                    {due > 0 ? (
                      <span className="shrink-0 rounded-full bg-[var(--fy-700)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                        {due} hoy
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Agenda rápida del cuaderno */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Agenda activa ({pendingTasks.length})
            </p>
            <button
              type="button"
              onClick={onOpenAgendaBoard}
              className="text-[11px] font-semibold text-[var(--fy-text)] hover:underline"
            >
              Abrir tablero
            </button>
          </div>
          {pendingTasks.length === 0 ? (
            <p className="rounded-[12px] bg-muted/60 px-3 py-2.5 text-[11px] text-muted-foreground">
              Sin tareas pendientes en este cuaderno.
            </p>
          ) : (
            <div className="space-y-1.5">
              {pendingTasks.slice(0, 5).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onToggleQuickTask(task)}
                  className="siga-focus flex w-full items-start gap-2 rounded-[14px] bg-muted/80 px-3 py-2 text-left transition-colors hover:bg-muted"
                >
                  {task.status === "done" ? (
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[var(--fy-mark)]" />
                  ) : (
                    <Circle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="line-clamp-2 text-xs font-medium text-foreground">
                    {task.title}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppCard>
  );
}
